import type { GetOption } from "client-ext-animevsub-helper"
import { Http } from "client-ext-animevsub-helper"
import {
  del as idbDel,
  entries as idbEntries,
  get as idbGet,
  set as idbSet
} from "idb-keyval"

import {
  decryptPlaylistText,
  decryptSegmentUrlWasm,
  evalPv,
  extractAvsKw,
  initAvsCore,
  makeSegProof,
  parseEnvelope,
  segKeyId,
  unwrapSegKey
} from "./avs-wasm"

/**
 * Player v1.35+ playlist resolution, delegating all decryption to
 * the shared avs-core crate (Rust/WASM, see `./avs-wasm`): `pv` and
 * the transformed token come from Boa+Taffy evaluation of the
 * player's inline script, the playlist envelope is decrypted by
 * Rust, segment placeholder URLs are resolved by Rust, and seg-keys
 * are fetched with the loader's `X-Seg-Proof` scheme (proof computed
 * from the per-page `_avsKw` by Rust) and replaced with blob URLs —
 * the same strategy the Android app uses with local files.
 *
 * Transport goes through the browser extension (`Http`), whose
 * service-worker fetch carries the browser TLS fingerprint and
 * cookies: player page, playlist and seg-keys are fetched in the
 * background (no player tab). The extension's tab transport and
 * its harvested `x-avs-pv`/`x-avs-sk`/`x-avs-kw` headers remain as
 * a fallback when the Rust evaluator cannot model a script shape.
 */

async function fetchViaExtension(
  url: string,
  options: {
    forceTab?: boolean
    headers?: Record<string, string>
    responseType?: "text" | "arraybuffer"
  } = {}
): Promise<{ data: string | ArrayBuffer; headers: Record<string, string>; status: number }> {
  try {
    const res = await Http.get({
      url,
      forceTab: options.forceTab ?? false,
      headers: options.headers,
      responseType: options.responseType ?? "text"
    } as GetOption)
    return {
      data: res.data,
      headers: res.headers,
      status: res.status
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : String(err ?? "")
    const code = (err as { code?: unknown })?.code
    if (code === "ERR_ADBLOCK_BLOCKED" || message.includes("ERR_ADBLOCK_BLOCKED")) {
      throw new Error(
        "Trình chặn quảng cáo đang chặn máy chủ phát (kể cả tab player storage.googleapiscdn.com mà extension mở). " +
          "Hãy tắt adblock hoặc whitelist cả animevsub.eu.org và storage.googleapiscdn.com, rồi thử lại."
      )
    }
    throw err
  }
}

/**
 * Background (service-worker) transport first: with the Rust
 * evaluator working, player/playlist/seg-key fetches no longer
 * need a real tab — the extension SW fetch carries the browser's
 * TLS fingerprint and cookies, and the pv/token/kw session comes
 * from the same HTML response. The tab transport remains as a
 * fallback (it also harvests pv/sk/kw/env globals from a rendered
 * player page) for sessions the evaluator cannot model. Each
 * transport gets one retry: tab-backed fetches can fail
 * transiently when the origin tab lands on a browser error page
 * (origin 5xx: the extension surfaces Chrome's "Frame with ID 0
 * is showing error page").
 */
async function fetchViaExtensionRetry(
  url: string,
  options: {
    headers?: Record<string, string>
    responseType?: "text" | "arraybuffer"
  } = {}
): Promise<{ data: string | ArrayBuffer; headers: Record<string, string>; status: number }> {
  let lastError: unknown
  for (const forceTab of [false, true]) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchViaExtension(url, { ...options, forceTab })
        if (res.status >= 200 && res.status < 300) return res
        lastError = new Error(`HTTP ${res.status}`)
        break
      } catch (error) {
        lastError = error
        await new Promise((resolve) => setTimeout(resolve, 800))
      }
    }
  }
  throw lastError
}

/**
 * Harvest the authoritative seg-key wrap key from a rendered player
 * tab's page globals (`window._avsKw`, surfaced as `x-avs-kw`). The
 * server rotates `_avsKw` on every HTML response, and seg-key tokens
 * are bound to the rendered page's session: a kw extracted from a
 * background-fetched HTML produces proofs the server rejects (or,
 * worse, wrapped keys that unwrap to the wrong AES key and garbage
 * plaintext). Returns undefined when no tab harvest is available.
 */
async function harvestTabKw(playerUrl: string): Promise<string | undefined> {
  try {
    const res = await fetchViaExtension(playerUrl, { forceTab: true })
    if (res.headers["x-client-env"])
      clientEnvHash = res.headers["x-client-env"]
    return res.headers["x-avs-kw"] || undefined
  } catch {
    return undefined
  }
}

// X-Client-Env fingerprint (`_avsProbe.envHash`) harvested from the
// player tab by the extension: chunk segment requests must carry it
// or the origin answers 403 "Missing segment token".
let clientEnvHash: string | null = null

export function getClientEnvHash(): string | null {
  return clientEnvHash
}

// Unwrapped seg-keys by playlist id + key-group index (seg-key ids
// change per session while the key bytes are stable per file/group,
// same cache key as the Android app). Values are blob: URLs handed
// to hls.js in place of the original seg-key URIs.
const SEG_KEY_BLOB_CACHE = new Map<string, string>()

async function fetchSegKeyBytes(
  uri: string,
  kw: string,
  origin: string
): Promise<Uint8Array | null> {
  const segId = segKeyId(uri)
  if (!segId) return null

  const kwBytes = new TextEncoder().encode(kw)
  const nonce = crypto.getRandomValues(new Uint8Array(16))
  const proof = makeSegProof(kwBytes, segId, nonce)
  if (!proof) return null
  const half1 = proof.split(".")[0] ?? ""

  const headers = {
    "X-Seg-Proof": proof,
    Referer: `${origin}/`,
    Accept: "*/*",
    // The loader sends its fingerprint env hash on seg-key requests
    // too; include it when a tab harvest has provided one.
    ...(clientEnvHash ? { "X-Client-Env": clientEnvHash } : {})
  }

  const unwrap = (resp: Uint8Array) =>
    unwrapSegKey(kwBytes, segId, half1, resp) ?? null

  // Primary: extension fetch (no CORS preflight). Background first
  // (fast, no tab churn); the tab transport is the fallback for
  // responses that only accept navigation-like requests.
  for (const forceTab of [false, true]) {
    try {
      const res = await fetchViaExtension(uri, {
        forceTab,
        headers,
        responseType: "arraybuffer"
      })
      if (res.status >= 200 && res.status < 300) {
        const bytes =
          res.data instanceof ArrayBuffer
            ? new Uint8Array(res.data)
            : new TextEncoder().encode(res.data as string)
        const key = unwrap(bytes)
        if (key) return key
      }
    } catch {
      // Try the next transport.
    }
  }

  // Fallback: plain fetch with the proof header (may hit CORS).
  try {
    const response = await fetch(uri, { headers })
    if (!response.ok) return null
    return unwrap(new Uint8Array(await response.arrayBuffer()))
  } catch {
    return null
  }
}

// Decrypted-playlist cache (IndexedDB via idb-keyval, per player
// file id): stores the envelope-decrypted text (seg-key URIs
// still original, segment placeholders decrypt locally per
// segment) plus the kw that issued them, so a later play of the
// same file skips the player fetch, pv evaluation and envelope
// decryption. Entries live for 60 days; an expired seg-key token
// inside a cached playlist self-invalidates on use (key fetch
// fails, entry dropped, full flow reruns).
const PLAYLIST_CACHE_PREFIX = "avs-playlist-v1:"
const PLAYLIST_CACHE_MAX = 20
const PLAYLIST_CACHE_TTL_MS = 60 * 24 * 60 * 60 * 1000

interface CachedPlaylist {
  kw: string
  text: string
  exp: number
  ts: number
}

async function readCachedPlaylist(
  id: string
): Promise<CachedPlaylist | null> {
  try {
    const entry = (await idbGet(
      PLAYLIST_CACHE_PREFIX + id
    )) as CachedPlaylist | undefined
    if (!entry?.text) return null
    if (entry.exp <= Date.now()) {
      await idbDel(PLAYLIST_CACHE_PREFIX + id)
      return null
    }
    return entry
  } catch {
    return null
  }
}

async function writeCachedPlaylist(
  id: string,
  kw: string,
  text: string
): Promise<void> {
  try {
    const entry: CachedPlaylist = {
      kw,
      text,
      exp: Date.now() + PLAYLIST_CACHE_TTL_MS,
      ts: Date.now()
    }
    await idbSet(PLAYLIST_CACHE_PREFIX + id, entry)
    // Prune oldest entries beyond the cap.
    const mine = (await idbEntries()).filter(([key]) =>
      String(key).startsWith(PLAYLIST_CACHE_PREFIX)
    )
    if (mine.length > PLAYLIST_CACHE_MAX) {
      const stamped = mine
        .map(([key, value]) => ({
          key: String(key),
          ts: (value as CachedPlaylist)?.ts ?? 0
        }))
        .sort((a, b) => a.ts - b.ts)
      for (const { key } of stamped.slice(
        0,
        mine.length - PLAYLIST_CACHE_MAX
      )) {
        await idbDel(key)
      }
    }
  } catch {
    // Cache is best-effort (quota/private mode); playback still works.
  }
}

async function deleteCachedPlaylist(id: string): Promise<void> {
  try {
    await idbDel(PLAYLIST_CACHE_PREFIX + id)
  } catch {
    // Ignore storage failures.
  }
}

/**
 * Resolve seg-key URIs in a decrypted playlist to blob URLs:
 * fetch each key with its proof, unwrap it, and point the
 * playlist at a blob so hls.js never has to send the proof
 * header itself. `allResolved` is false when any key failed.
 */
async function replaceSegKeyUris(
  text: string,
  kw: string | undefined,
  origin: string,
  id: string
): Promise<{ text: string; allResolved: boolean }> {
  const keyUris = [
    ...text.matchAll(/#EXT-X-KEY:[^\n]*URI="([^"]+)"/g)
  ].map((match) => match[1] ?? "")
  const streamKeyUris = keyUris.filter((uri) => segKeyId(uri))
  if (streamKeyUris.length === 0) return { text, allResolved: true }
  if (!kw) return { text, allResolved: false }
  // Fetch key groups concurrently; each still maps back to its
  // playlist position for the blob cache key and URI replacement.
  const blobUrls = await Promise.all(
    streamKeyUris.map(async (uri, index) => {
      const cacheKey = `${id}:${index}`
      let blobUrl = SEG_KEY_BLOB_CACHE.get(cacheKey)
      if (!blobUrl) {
        const keyBytes = await fetchSegKeyBytes(uri, kw, origin)
        if (keyBytes && keyBytes.length === 16) {
          blobUrl = URL.createObjectURL(
            new Blob([keyBytes.buffer as ArrayBuffer], {
              type: "application/octet-stream"
            })
          )
          SEG_KEY_BLOB_CACHE.set(cacheKey, blobUrl)
        }
      }
      return blobUrl
    })
  )
  let out = text
  let allResolved = true
  streamKeyUris.forEach((uri, index) => {
    const blobUrl = blobUrls[index]
    if (blobUrl) {
      out = out.split(uri).join(blobUrl)
    } else {
      allResolved = false
    }
  })
  return { text: out, allResolved }
}

export async function resolvePlayerPlaylist(playerUrl: string): Promise<string> {
  if (!(await initAvsCore())) {
    throw new Error("avs-core unlock failed")
  }

  // Fast path: decrypted playlist cached per player file id (the
  // id is the last path segment of the player URL). Only seg-key
  // resolution runs; if any key fails (expired token), drop the
  // entry and fall through to the full flow below.
  const urlFileId =
    new URL(playerUrl).pathname.split("/").filter(Boolean).pop() ?? ""
  if (urlFileId) {
    const cached = await readCachedPlaylist(urlFileId)
    if (cached) {
      const { text, allResolved } = await replaceSegKeyUris(
        cached.text,
        cached.kw,
        new URL(playerUrl).origin,
        urlFileId
      )
      if (allResolved) return text
      // A cached kw from a background-only session may not match
      // the session these seg-key tokens were minted for (proofs
      // rejected). Harvest the rendered tab's kw and retry once
      // before dropping the entry.
      const tabKw = await harvestTabKw(playerUrl)
      if (tabKw && tabKw !== cached.kw) {
        console.warn(
          "[avs] cached playlist kw rejected seg-key proofs, harvested kw from player tab"
        )
        const retry = await replaceSegKeyUris(
          cached.text,
          tabKw,
          new URL(playerUrl).origin,
          urlFileId
        )
        if (retry.allResolved) {
          await writeCachedPlaylist(urlFileId, tabKw, cached.text)
          return retry.text
        }
      }
      await deleteCachedPlaylist(urlFileId)
    }
  }

  // Background fetch first (no player tab): the extension service
  // worker fetch carries the browser TLS fingerprint and cookies,
  // and avs-core evaluates pv/token from the HTML itself. The tab
  // transport inside fetchViaExtensionRetry is the fallback; if
  // the evaluator cannot model this player version, we refetch in
  // a real tab below and harvest pv/sk/kw from its page globals.
  const firstPlayer = await fetchViaExtensionRetry(playerUrl, {})
  let { status, headers } = firstPlayer
  let html = firstPlayer.data as string
  if (status < 200 || status >= 300) {
    throw new Error(`player fetch failed: ${status} ${html.slice(0, 300)}`)
  }

  const id =
    html.match(/const\s+id\s*=\s*"([^"]+)"/)?.[1] ??
    html.match(/\bid\s*=\s*"([0-9a-f]{16,})"/i)?.[1]
  if (!id) throw new Error("player fetch failed: không tìm thấy id player")

  const fc = btoa(new URL(playerUrl).host)

  const harden = /_avsCryptoHarden\s+=\s+true/.test(html)
  const hardenShadow = /_avsCryptoHardenShadow\s+=\s+true/.test(html)
  const rawAvsSk =
    html
      .match(/avsToken\s=\s*"([^"]*)"(?:\s*\+\s*"([^"]*)")*/)?.slice(1)
      .filter(Boolean)
      .join("") ?? ""
  const queryToken = new URL(playerUrl).searchParams.get("token") ?? ""

  // Primary: avs-core evaluates the player's inline script itself.
  let pv: string | undefined
  let pvFromEval = false
  let transformedSk: string | null | undefined
  try {
    const evaluated = evalPv(html, rawAvsSk)
    pv = evaluated?.pv
    pvFromEval = Boolean(pv)
    transformedSk = evaluated?.sk
    console.log(
      "[avs] evalPv:",
      evaluated,
      "htmlLen:",
      html.length,
      "hasPvScript:",
      html.includes("_avsPv"),
      "harvestedPv:",
      headers["x-avs-pv"] ?? null,
      "harvestedSk:",
      headers["x-avs-sk"] ? "<present>" : null
    )
  } catch (error) {
    console.warn("[avs] evalPv threw, falling back to harvested headers:", error)
  }
  pv ??= headers["x-avs-pv"] || undefined
  if (!pv) {
    // Evaluator could not model this player version: fall back to
    // a real tab and harvest pv/sk/kw from its page globals.
    const tabRes = await fetchViaExtension(playerUrl, { forceTab: true })
    if (tabRes.status >= 200 && tabRes.status < 300) {
      headers = { ...headers, ...tabRes.headers }
      html = tabRes.data as string
      pv = headers["x-avs-pv"] || undefined
      transformedSk ??= headers["x-avs-sk"] || undefined
    }
  }
  if (!pv) throw new Error("player fetch failed: không sinh được tham số pv")
  if (headers["x-client-env"]) clientEnvHash = headers["x-client-env"]

  // The kw must come from the same source as the pv/token pair:
  // seg-key tokens are bound to the session that minted them, and
  // _avsKw rotates per HTML response. When pv came from evaluating
  // the fetched HTML, the kw in that same HTML is the matching one
  // (headers harvested by a tab transport belong to the rendered
  // frame's session, whose fetch() body is a different response).
  // When pv came from harvested tab globals, their kw matches.
  let kw: string | undefined
  try {
    kw = pvFromEval
      ? extractAvsKw(html)
      : headers["x-avs-kw"] || extractAvsKw(html)
  } catch {
    kw = headers["x-avs-kw"]
  }
  let kwFromTab = !pvFromEval && Boolean(headers["x-avs-kw"])

  const urlPlaylist = new URL(playerUrl)
  urlPlaylist.pathname = `/playlist/${id}/playlist.m3u8`
  urlPlaylist.search = new URLSearchParams({
    token: transformedSk || headers["x-avs-sk"] || rawAvsSk || queryToken,
    fc,
    pv
  }).toString()

  let playlistUrl = urlPlaylist.toString()
  let playlistHeadersInit = clientEnvHash
    ? { "X-Client-Env": clientEnvHash }
    : undefined
  // Background fetch first; on failure warm up cf_clearance by
  // loading the player page in the extension anchor tab (its HTML
  // navigation lets the managed challenge issue the clearance
  // cookie and anchors the tab in the session context the
  // playlist was minted for), then retry with all transports.
  // Binding the playlist session to the fingerprint env when known
  // (harvested earlier from a tab): chunk segment tokens are only
  // issued to env-bound sessions.
  let playlistResult:
    | {
        data: string | ArrayBuffer
        headers: Record<string, string>
        status: number
      }
    | null
    | undefined = await fetchViaExtension(playlistUrl, {
    headers: playlistHeadersInit,
    forceTab: false
  }).catch(() => null)
  if (
    !playlistResult ||
    playlistResult.status < 200 ||
    playlistResult.status >= 300
  ) {
    // Falling back to the tab means something in the background
    // path is broken for this player variant (evaluator pv/sk
    // rejected, or the origin gating the background session).
    // Surface it loudly instead of silently papering over it:
    // repeated fallbacks for a file indicate an evaluator gap.
    console.warn(
      `[avs] background playlist rejected (status=${playlistResult?.status ?? "network-error"}), harvesting pv/sk/kw from player tab`
    )
    // Warm up in the tab transport: loading the player page in
    // the anchor tab lets the managed challenge issue cookies
    // and anchors the tab in a real player session. Harvest that
    // session's pv/sk/kw/env and rebuild the playlist URL with
    // them — the playlist endpoint is bound to the session that
    // minted pv/token, so mixing pairs across contexts fails.
    const warm = await fetchViaExtension(playerUrl, {
      forceTab: true
    }).catch(() => null)
    if (warm && (warm.headers["x-avs-pv"] || warm.headers["x-avs-sk"])) {
      if (warm.headers["x-avs-pv"]) pv = warm.headers["x-avs-pv"]
      if (warm.headers["x-avs-sk"]) transformedSk = warm.headers["x-avs-sk"]
      if (warm.headers["x-avs-kw"]) {
        kw = warm.headers["x-avs-kw"]
        kwFromTab = true
      }
      if (warm.headers["x-client-env"]) {
        clientEnvHash = warm.headers["x-client-env"]
        playlistHeadersInit = { "X-Client-Env": clientEnvHash }
      }
      urlPlaylist.search = new URLSearchParams({
        token: transformedSk || headers["x-avs-sk"] || rawAvsSk || queryToken,
        fc,
        pv
      }).toString()
      playlistUrl = urlPlaylist.toString()
    }
    playlistResult = await fetchViaExtensionRetry(playlistUrl, {
      headers: playlistHeadersInit
    })
  }
  const { data: bodyRaw, headers: plHeaders, status: plStatus } =
    playlistResult
  const body = bodyRaw as string
  if (plStatus < 200 || plStatus >= 300) {
    throw new Error(
      `playlist fetch failed: ${plStatus} cf-mitigated=${plHeaders["cf-mitigated"] ?? ""} ${body.slice(0, 200)}`
    )
  }

  if (plHeaders["x-client-env"]) clientEnvHash = plHeaders["x-client-env"]

  const envelope = plHeaders["x-envelope"] ?? ""
  let stag: string, etag: string, envId: string, custom: string
  if (envelope) {
    const parsed = parseEnvelope(envelope)
    stag = parsed.stag
    etag = parsed.etag
    envId = parsed.id
    custom = parsed.custom
  } else {
    stag = plHeaders["x-edge-tag"] ?? ""
    etag = plHeaders["x-cache-node"] ?? ""
    envId = plHeaders["x-request-trace"] ?? "0"
    custom = decodeURIComponent(plHeaders["x-proxy-digest"] ?? "anon")
  }

  const origin = urlPlaylist.origin
  const decrypted = decryptPlaylistText({
    body,
    stag,
    etag,
    custom,
    id: envId,
    harden,
    hardenShadow,
    origin
  })

  // Resolve seg-keys now (like Android): fetch each key with its
  // proof, unwrap it, and point the playlist at a blob: URL so
  // hls.js never has to send the proof header itself.
  let resolved = await replaceSegKeyUris(decrypted, kw, origin, id)
  if (!resolved.allResolved && !kwFromTab) {
    // The kw extracted from a background-fetched HTML is rotated
    // per response and may not match the session the seg-key
    // tokens were minted for (proofs rejected). Harvest the
    // rendered tab's kw and retry once. This is lazy on purpose:
    // most plays resolve background-only and must not open a tab.
    const tabKw = await harvestTabKw(playerUrl)
    if (tabKw && tabKw !== kw) {
      console.warn(
        "[avs] seg-key proofs rejected with background kw, harvested kw from player tab"
      )
      kw = tabKw
      kwFromTab = true
      resolved = await replaceSegKeyUris(decrypted, kw, origin, id)
    }
  }

  // Chunk segment requests must carry the fingerprint env hash or
  // the origin answers 403 "Missing segment token". Background-only
  // sessions may not have harvested one yet (the FAST playlist
  // variant carries no x-client-env header), so harvest it from a
  // rendered tab once here; the hls loader reads it from then on.
  if (!clientEnvHash) {
    try {
      const warm = await fetchViaExtension(playerUrl, { forceTab: true })
      if (warm.headers["x-client-env"])
        clientEnvHash = warm.headers["x-client-env"]
    } catch {
      // No env available; chunk requests will surface the origin error.
    }
  }

  // Cache the decrypted playlist (original seg-key URIs) plus the
  // session kw, so the next play of this file skips the player
  // fetch, pv evaluation and envelope decryption entirely. Written
  // after seg-key resolution so the kw that actually resolved the
  // keys is what gets cached (a wrong kw would poison every
  // later fast-path play). Only cache when every key resolved:
  // caching an unresolved playlist with an unproven kw makes the
  // fast path retry the same failing proofs on every play.
  if (kw && resolved.allResolved)
    await writeCachedPlaylist(id, kw, decrypted)

  return resolved.text
}

/**
 * Resolve a placeholder segment URL (`/hls/{fileId}.ts?e=...&i=...`)
 * to the real media URL via avs-core. Non-placeholder URLs are
 * returned unchanged by the Rust implementation.
 */
export async function decryptSegmentUrl(
  url: string,
  sessionKey = ""
): Promise<string> {
  if (!(await initAvsCore())) {
    throw new Error("avs-core unlock failed")
  }
  return decryptSegmentUrlWasm(url, sessionKey || undefined)
}

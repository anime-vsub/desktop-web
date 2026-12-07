import type { GetOption } from "client-ext-animevsub-helper"
import { Http } from "client-ext-animevsub-helper"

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
 * Transport still goes through the browser extension (`Http`):
 * the player page and playlist are fetched from a real tab
 * (forceTab) because the session pair (pv/token) is bound to that
 * tab context, and a background fetch is rejected as
 * "Invalid session". The extension-harvested `x-avs-pv`/`x-avs-sk`
 * response headers remain as a fallback when the Rust evaluator
 * cannot model a script shape.
 */

async function fetchViaExtension(
  url: string,
  options: {
    forceTab?: boolean
    headers?: Record<string, string>
    responseType?: "text" | "arraybuffer"
  } = {}
): Promise<{ data: string | ArrayBuffer; headers: Record<string, string>; status: number }> {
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
}

/**
 * Tab-backed fetches can fail transiently when the origin tab lands
 * on a browser error page (origin 5xx: the extension surfaces
 * Chrome's "Frame with ID 0 is showing error page"). One retry with
 * a fresh tab usually clears it.
 */
async function fetchViaExtensionRetry(
  url: string,
  options: {
    forceTab?: boolean
    headers?: Record<string, string>
    responseType?: "text" | "arraybuffer"
  } = {}
): Promise<{ data: string | ArrayBuffer; headers: Record<string, string>; status: number }> {
  try {
    return await fetchViaExtension(url, options)
  } catch (error) {
    await new Promise((resolve) => setTimeout(resolve, 800))
    return fetchViaExtension(url, options).catch(() => {
      throw error
    })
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
    Accept: "*/*"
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

export async function resolvePlayerPlaylist(playerUrl: string): Promise<string> {
  if (!(await initAvsCore())) {
    throw new Error("avs-core unlock failed")
  }

  // Fetch inside a real tab on the player origin: the pv/token pair
  // is bound to that session, and a background fetch (different
  // Sec-Fetch metadata) gets "Invalid session" back.
  const { data: htmlRaw, status, headers } = await fetchViaExtensionRetry(playerUrl, {
    forceTab: true
  })
  const html = htmlRaw as string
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
  let transformedSk: string | null | undefined
  try {
    const evaluated = evalPv(html, rawAvsSk)
    pv = evaluated?.pv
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
  if (!pv) throw new Error("player fetch failed: không sinh được tham số pv")
  if (headers["x-client-env"]) clientEnvHash = headers["x-client-env"]

  // Prefer the kw harvested from the anchor tab's page globals:
  // the server rotates _avsKw on every HTML response, so the value
  // in the fetched HTML may not match the session the playlist
  // (and its seg-key URIs) was issued to.
  const kw = (() => {
    try {
      return headers["x-avs-kw"] || extractAvsKw(html)
    } catch {
      return headers["x-avs-kw"]
    }
  })()

  const urlPlaylist = new URL(playerUrl)
  urlPlaylist.pathname = `/playlist/${id}/playlist.m3u8`
  urlPlaylist.search = new URLSearchParams({
    token: transformedSk || headers["x-avs-sk"] || rawAvsSk || queryToken,
    fc,
    pv
  }).toString()

  const playlistUrl = urlPlaylist.toString()
  const { data: bodyRaw, headers: plHeaders, status: plStatus } =
    await fetchViaExtensionRetry(playlistUrl, {
      forceTab: true,
      // Bind the playlist session to the fingerprint env: chunk
      // segment tokens are only issued to env-bound sessions.
      headers: clientEnvHash ? { "X-Client-Env": clientEnvHash } : undefined
    })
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
  let decrypted = decryptPlaylistText({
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
  const keyUris = [
    ...decrypted.matchAll(/#EXT-X-KEY:[^\n]*URI="([^"]+)"/g)
  ].map((match) => match[1] ?? "")
  const streamKeyUris = keyUris.filter((uri) => segKeyId(uri))
  if (streamKeyUris.length > 0 && kw) {
    // Fetch key groups concurrently; each still maps back to its
    // playlist position for the cache key and URI replacement.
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
    streamKeyUris.forEach((uri, index) => {
      const blobUrl = blobUrls[index]
      if (blobUrl) decrypted = decrypted.split(uri).join(blobUrl)
    })
  }

  return decrypted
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

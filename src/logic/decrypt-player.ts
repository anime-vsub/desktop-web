import type { GetOption } from "client-ext-animevsub-helper"
import { Http } from "client-ext-animevsub-helper"
import {
  del as idbDel,
  entries as idbEntries,
  get as idbGet,
  set as idbSet
} from "idb-keyval"

import {
  buildPlaylistUrl,
  decryptPlaylistFromHeaders,
  decryptSegmentUrlWasm,
  evalPv,
  extractPlayerInfo,
  initAvsCore,
  makeSegProof,
  playlistKeySlots,
  segKeyB3,
  segKeyRequestHeaders,
  segProofHalf1,
  unwrapSegKey,
  validateMediaKey
} from "./avs-wasm"

/**
 * Player v1.35+ playlist resolution, delegating all decryption to
 * the shared avs-core crate (Rust/WASM, see `./avs-wasm`): `pv` and
 * the transformed token are evaluated automatically by the rendered
 * player page or by Boa+Taffy on the player's inline script, the
 * playlist envelope is decrypted by Rust, segment placeholder URLs
 * are resolved by Rust, and seg-keys are fetched with the loader's
 * `X-Seg-Proof` scheme (proof computed from the rendered page's
 * `_avsKw` by Rust) and replaced with blob URLs — the same strategy
 * the Android app uses with local files.
 *
 * Primary transport is the live rendered player session inside the
 * extension's embedded iframe: the frame fetches its own raw
 * playlist and all seg-keys with the rendered session's `_avsKw`
 * and `X-Client-Env`, without letting JWPlayer play, seek or
 * download media segments. The extension's background/tab HTTP
 * transport remains as a fallback for extension builds or player
 * variants without the live capture API.
 */

interface LiveCaptureSegKeySpec {
  url: string
  proof?: string
  env?: string
}

interface LiveCaptureRequest {
  action: "playlist" | "segKeys" | "close"
  expectedKw?: string
  segKeys?: LiveCaptureSegKeySpec[]
  timeoutMs?: number
}

interface LiveCapturePlaylist {
  body: string
  headers: Record<string, string>
  kw: string
  kwT?: unknown
  envHash: string
  origin: string
  playlistUrl: string
  harden: boolean
  hardenShadow: boolean
}

interface LiveCaptureSegKeyResult {
  url: string
  ok: boolean
  status?: number
  data?: string
  error?: string
}

interface LiveCaptureResult {
  ok: boolean
  error?: string
  diag?: string
  playlist?: LiveCapturePlaylist
  segKeys?: LiveCaptureSegKeyResult[]
}

async function fetchViaExtension(
  url: string,
  options: {
    forceTab?: boolean
    headers?: Record<string, string>
    responseType?: "text" | "arraybuffer"
    playerCapture?: LiveCaptureRequest
  } = {}
): Promise<{
  data: string | ArrayBuffer
  headers: Record<string, string>
  status: number
}> {
  try {
    const request = {
      url,
      forceTab: options.forceTab ?? false,
      headers: options.headers,
      responseType: options.responseType ?? "text",
      ...(options.playerCapture ? { playerCapture: options.playerCapture } : {})
    } as GetOption
    const res = await Http.get(request)
    return {
      data: res.data,
      headers: res.headers,
      status: res.status
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err ?? "")
    const code = (err as { code?: unknown })?.code
    if (
      code === "ERR_ADBLOCK_BLOCKED" ||
      message.includes("ERR_ADBLOCK_BLOCKED")
    ) {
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
): Promise<{
  data: string | ArrayBuffer
  headers: Record<string, string>
  status: number
}> {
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

// X-Client-Env fingerprint (`_avsProbe.envHash`) harvested from the
// rendered player session. Persisted across reloads (same role as
// Android's SharedPreferences KEY_CLIENT_ENV) so cached replays and
// chunk requests keep the session fingerprint.
const CLIENT_ENV_STORAGE_KEY = "avs-client-env-v1"

function loadStoredClientEnv(): string | null {
  try {
    if (typeof localStorage === "undefined") return null
    const value = localStorage.getItem(CLIENT_ENV_STORAGE_KEY)
    return value || null
  } catch {
    return null
  }
}

let clientEnvHash: string | null = loadStoredClientEnv()

function setClientEnvHash(value: string | null | undefined): void {
  if (!value || value === clientEnvHash) return
  clientEnvHash = value
  try {
    if (typeof localStorage !== "undefined")
      localStorage.setItem(CLIENT_ENV_STORAGE_KEY, value)
  } catch {
    // Storage unavailable (private mode/quota); in-memory copy still works.
  }
}

export function getClientEnvHash(): string | null {
  return clientEnvHash
}

// Base64 helpers for compact IndexedDB seg-key storage.
function bytesToBase64(bytes: Uint8Array): string {
  let binary = ""
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize)
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++)
    bytes[index] = binary.charCodeAt(index)
  return bytes
}

interface KwClock {
  serverEpoch: number | null
  loadMs: number | null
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
async function harvestTabKw(
  playerUrl: string
): Promise<{ kw?: string; clock: KwClock } | undefined> {
  try {
    const res = await fetchViaExtension(playerUrl, { forceTab: true })
    setClientEnvHash(res.headers["x-client-env"])
    const clock: KwClock = {
      serverEpoch: null,
      loadMs: Date.now()
    }
    if (typeof res.data === "string") {
      try {
        const info = extractPlayerInfo(res.data)
        clock.serverEpoch = info.avsKwT ?? null
        clock.loadMs = info.avsKwTLoadMs ?? clock.loadMs
      } catch {
        // Keep the fetch clock when the HTML cannot be parsed.
      }
    }
    return {
      kw: res.headers["x-avs-kw"] || undefined,
      clock
    }
  } catch {
    return undefined
  }
}

// Unwrapped seg-keys by playlist id + key-group index (seg-key ids
// change per session while the key bytes are stable per file/group,
// same cache key as the Android app). Values are blob: URLs handed
// to hls.js in place of the original seg-key URIs.
const SEG_KEY_BLOB_CACHE = new Map<string, string>()
const SEG_KEY_BLOB_CACHE_MAX = 512

interface StreamKeySlot {
  uri: string
  index: number
  segId: string
}

function extractStreamKeySlots(text: string): StreamKeySlot[] {
  // A playlist may repeat the same key declaration for every
  // segment; avs-core deduplicates unique key-group URIs in order.
  return playlistKeySlots(text)
}

/** Normalize the live page's `_avsKwT = [serverEpoch, loadMs]` value. */
function parseKwT(value: unknown): KwClock {
  if (Array.isArray(value)) {
    const serverEpoch = Number(value[0])
    const loadMs = Number(value[1])
    return {
      serverEpoch:
        Number.isFinite(serverEpoch) && serverEpoch > 0 ? serverEpoch : null,
      loadMs: Number.isFinite(loadMs) && loadMs > 0 ? loadMs : null
    }
  }
  if (typeof value === "string" && value.trim()) {
    try {
      return parseKwT(JSON.parse(value))
    } catch {
      // Fall through to the missing-clock result.
    }
  }
  return { serverEpoch: null, loadMs: null }
}

function proofForSegId(
  kwBytes: Uint8Array,
  segId: string,
  b3: string
): { proof: string; half1: string } {
  const nonce = crypto.getRandomValues(new Uint8Array(16))
  const proof = makeSegProof(kwBytes, segId, nonce, b3)
  return { proof, half1: segProofHalf1(proof, b3) }
}

/** First media segment line that follows a playlist key URI. */
function segmentUriForKey(playlist: string, keyUri: string): string | null {
  let activeKey = ""
  for (const raw of playlist.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith("#EXT-X-KEY")) {
      const match = /URI="([^"]+)"/.exec(line)
      activeKey = match?.[1] ?? ""
      continue
    }
    if (line.startsWith("#")) continue
    if (activeKey === keyUri) return line
  }
  return null
}

function resolveSegmentUrlForValidation(
  rawSegment: string,
  baseUrl: string
): string {
  let segmentUrl = rawSegment
  try {
    const decrypted = decryptSegmentUrlWasm(rawSegment)
    if (decrypted) segmentUrl = decrypted
  } catch {
    // Keep the raw segment URL when placeholder decryption fails.
  }
  if (!/^https?:\/\//i.test(segmentUrl)) {
    try {
      segmentUrl = new URL(segmentUrl, baseUrl).href
    } catch {
      // Keep the relative URL for the fetch attempt.
    }
  }
  return segmentUrl
}

async function fetchSegmentHead(
  url: string,
  env: string | undefined
): Promise<Uint8Array | null> {
  const headers: Record<string, string> = {
    Accept: "*/*",
    Range: "bytes=0-1279"
  }
  if (env) headers["X-Client-Env"] = env
  for (const forceTab of [false, true]) {
    try {
      const res = await fetchViaExtension(url, {
        forceTab,
        headers,
        responseType: "arraybuffer"
      })
      if (res.status >= 200 && res.status < 300) {
        const bytes =
          res.data instanceof ArrayBuffer
            ? new Uint8Array(res.data)
            : base64ToBytes(String(res.data))
        if (bytes.length) return bytes
      }
    } catch {
      // Try the next transport before rejecting the key.
    }
  }
  return null
}

/**
 * Verify freshly fetched keys decrypt their playlist's first segment
 * to real media. Decoy keys produce random plaintext and are dropped
 * before they can be cached or handed to the player.
 */
async function validateFetchedKeys(
  playlist: string,
  playlistUrl: string,
  slots: StreamKeySlot[],
  keys: Map<number, Uint8Array>,
  env: string | undefined
): Promise<Map<number, Uint8Array>> {
  const validated = new Map<number, Uint8Array>()
  for (const slot of slots) {
    const key = keys.get(slot.index)
    if (!key) continue
    const rawSegment = segmentUriForKey(playlist, slot.uri)
    if (!rawSegment) continue
    const segmentUrl = resolveSegmentUrlForValidation(rawSegment, playlistUrl)
    const head = await fetchSegmentHead(segmentUrl, env)
    if (!head || !validateMediaKey(key, head)) {
      console.warn(
        `[avs] seg-key failed segment validation for slot ${slot.index}`
      )
      continue
    }
    validated.set(slot.index, key)
  }
  return validated
}

function safeFileId(fileId: string): string {
  return (fileId || "unknown").replace(/[^0-9a-zA-Z_-]/g, "_")
}

function segKeyCacheKey(fileId: string, index: number): string {
  return `${SEG_KEY_CACHE_PREFIX}${safeFileId(fileId)}:${index}`
}

function blobCacheKey(fileId: string, index: number): string {
  return `${safeFileId(fileId)}:${index}`
}

function blobUrlForKey(
  fileId: string,
  index: number,
  keyBytes: Uint8Array
): string {
  const cacheKey = blobCacheKey(fileId, index)
  let blobUrl = SEG_KEY_BLOB_CACHE.get(cacheKey)
  if (blobUrl) {
    // Refresh insertion order so the cap evicts the least recently used URL.
    SEG_KEY_BLOB_CACHE.delete(cacheKey)
    SEG_KEY_BLOB_CACHE.set(cacheKey, blobUrl)
    return blobUrl
  }
  blobUrl = URL.createObjectURL(
    new Blob([keyBytes.buffer as ArrayBuffer], {
      type: "application/octet-stream"
    })
  )
  SEG_KEY_BLOB_CACHE.set(cacheKey, blobUrl)
  while (SEG_KEY_BLOB_CACHE.size > SEG_KEY_BLOB_CACHE_MAX) {
    const oldestKey = SEG_KEY_BLOB_CACHE.keys().next().value
    if (oldestKey === undefined) break
    const oldestUrl = SEG_KEY_BLOB_CACHE.get(oldestKey)
    SEG_KEY_BLOB_CACHE.delete(oldestKey)
    if (oldestUrl) URL.revokeObjectURL(oldestUrl)
  }
  return blobUrl
}

// Decrypted-playlist cache (IndexedDB via idb-keyval, per player
// file id): stores the envelope-decrypted text (seg-key URIs
// still original, segment placeholders decrypt locally per
// segment) plus the kw that issued them, so a later play of the
// same file skips the player fetch, pv evaluation and envelope
// decryption. Entries live for 60 days; an expired seg-key token
// inside a cached playlist self-invalidates on use (key fetch
// fails, entry dropped, full flow reruns).
const PLAYLIST_CACHE_PREFIX = "avs-playlist-v2:"
const PLAYLIST_CACHE_MAX = 20
const PLAYLIST_CACHE_TTL_MS = 60 * 24 * 60 * 60 * 1000

// Per-file + key-group-index seg-key cache. Keys are tiny (16
// bytes) and stable across sessions, but the cache is still bounded
// and pruned on write so IndexedDB usage cannot grow without limit.
const SEG_KEY_CACHE_PREFIX = "avs-segkey-v2:"
const SEG_KEY_CACHE_MAX = 2000
const SEG_KEY_CACHE_TTL_MS = 60 * 24 * 60 * 60 * 1000

interface CachedPlaylist {
  kw: string
  text: string
  exp: number
  ts: number
  kwServerEpoch?: number | null
  kwLoadMs?: number | null
  playlistUrl?: string
}

interface CachedSegKey {
  key: string
  exp: number
  ts: number
}

async function readCachedPlaylist(id: string): Promise<CachedPlaylist | null> {
  try {
    const entry = (await idbGet(PLAYLIST_CACHE_PREFIX + id)) as
      | CachedPlaylist
      | undefined
    if (!entry?.text) return null
    const exp = entry.exp ?? (entry.ts ?? 0) + PLAYLIST_CACHE_TTL_MS
    if (exp <= Date.now()) {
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
  text: string,
  kwClock?: {
    serverEpoch: number | null
    loadMs: number | null
    playlistUrl?: string
  }
): Promise<void> {
  try {
    const now = Date.now()
    const entry: CachedPlaylist = {
      kw,
      text,
      exp: now + PLAYLIST_CACHE_TTL_MS,
      ts: now,
      kwServerEpoch: kwClock?.serverEpoch ?? null,
      kwLoadMs: kwClock?.loadMs ?? null,
      playlistUrl: kwClock?.playlistUrl
    }
    await idbSet(PLAYLIST_CACHE_PREFIX + id, entry)
    // Prune expired entries and oldest entries beyond the cap.
    const mine = (await idbEntries()).filter(([key]) =>
      String(key).startsWith(PLAYLIST_CACHE_PREFIX)
    )
    const active: { key: string; ts: number }[] = []
    for (const [key, value] of mine) {
      const stored = value as CachedPlaylist | undefined
      const exp = stored?.exp ?? (stored?.ts ?? 0) + PLAYLIST_CACHE_TTL_MS
      if (!stored || exp <= now) {
        await idbDel(String(key))
      } else {
        active.push({ key: String(key), ts: stored.ts ?? 0 })
      }
    }
    if (active.length > PLAYLIST_CACHE_MAX) {
      active.sort((a, b) => a.ts - b.ts)
      for (const { key } of active.slice(
        0,
        active.length - PLAYLIST_CACHE_MAX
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

async function readCachedSegKey(
  fileId: string,
  index: number
): Promise<Uint8Array | null> {
  try {
    const cacheKey = segKeyCacheKey(fileId, index)
    const entry = (await idbGet(cacheKey)) as CachedSegKey | undefined
    if (!entry?.key) return null
    const exp = entry.exp ?? (entry.ts ?? 0) + SEG_KEY_CACHE_TTL_MS
    if (exp <= Date.now()) {
      await idbDel(cacheKey)
      return null
    }
    const bytes = base64ToBytes(entry.key)
    return bytes.length === 16 ? bytes : null
  } catch {
    return null
  }
}

async function writeCachedSegKeys(
  entries: { fileId: string; index: number; key: Uint8Array }[]
): Promise<void> {
  if (!entries.length) return
  try {
    const now = Date.now()
    const exp = now + SEG_KEY_CACHE_TTL_MS
    for (const entry of entries) {
      if (entry.key.length !== 16) continue
      await idbSet(segKeyCacheKey(entry.fileId, entry.index), {
        key: bytesToBase64(entry.key),
        exp,
        ts: now
      } satisfies CachedSegKey)
    }
    const all = (await idbEntries()).filter(([key]) =>
      String(key).startsWith(SEG_KEY_CACHE_PREFIX)
    )
    const active: { key: string; ts: number }[] = []
    for (const [key, value] of all) {
      const stored = value as CachedSegKey | undefined
      const storedExp = stored?.exp ?? (stored?.ts ?? 0) + SEG_KEY_CACHE_TTL_MS
      if (!stored || storedExp <= now) {
        await idbDel(String(key))
      } else {
        active.push({ key: String(key), ts: stored.ts ?? 0 })
      }
    }
    if (active.length > SEG_KEY_CACHE_MAX) {
      active.sort((a, b) => a.ts - b.ts)
      for (const { key } of active.slice(
        0,
        active.length - SEG_KEY_CACHE_MAX
      )) {
        await idbDel(key)
      }
    }
  } catch {
    // Cache is best-effort; playback still works.
  }
}

async function resolveKeysFromCacheAndText(
  text: string,
  slots: StreamKeySlot[],
  fileId: string,
  preloaded?: Map<number, Uint8Array>
): Promise<{ text: string; missing: StreamKeySlot[] }> {
  let out = text
  const missing: StreamKeySlot[] = []
  for (const slot of slots) {
    const cacheKey = blobCacheKey(fileId, slot.index)
    let blobUrl = SEG_KEY_BLOB_CACHE.get(cacheKey)
    if (!blobUrl) {
      const bytes =
        preloaded?.get(slot.index) ??
        (await readCachedSegKey(fileId, slot.index))
      if (!bytes || bytes.length !== 16) {
        missing.push(slot)
        continue
      }
      blobUrl = blobUrlForKey(fileId, slot.index, bytes)
    }
    out = out.split(slot.uri).join(blobUrl)
  }
  return { text: out, missing }
}

async function fetchSegKeyBytesForSlot(
  uri: string,
  segId: string,
  kw: string,
  b3: string,
  origin: string
): Promise<Uint8Array | null> {
  const kwBytes = new TextEncoder().encode(kw)
  const { proof, half1 } = proofForSegId(kwBytes, segId, b3)
  if (!proof) return null

  const headers = {
    ...segKeyRequestHeaders(proof, clientEnvHash ?? undefined),
    Referer: `${origin}/`,
    Accept: "*/*"
  }

  const unwrap = (resp: Uint8Array) => {
    const key = unwrapSegKey(kwBytes, segId, half1, b3, resp)
    return key && key.length === 16 ? key : null
  }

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
    const key = unwrap(new Uint8Array(await response.arrayBuffer()))
    return key
  } catch {
    return null
  }
}

async function fetchMissingKeysViaProof(
  slots: StreamKeySlot[],
  kw: string,
  b3: string,
  origin: string
): Promise<Map<number, Uint8Array>> {
  const results = await Promise.all(
    slots.map(async (slot) => {
      const key = await fetchSegKeyBytesForSlot(
        slot.uri,
        slot.segId,
        kw,
        b3,
        origin
      )
      return key ? ([slot.index, key] as const) : null
    })
  )
  const keys = new Map<number, Uint8Array>()
  for (const entry of results) {
    if (entry) keys.set(entry[0], entry[1])
  }
  return keys
}

async function invokePlayerCapture(
  playerUrl: string,
  capture: LiveCaptureRequest
): Promise<LiveCaptureResult | null> {
  try {
    const res = await fetchViaExtension(playerUrl, {
      playerCapture: capture,
      responseType: "text"
    })
    if (res.status < 200 || res.status >= 300) return null
    const payload =
      typeof res.data === "string"
        ? res.data
        : new TextDecoder().decode(res.data)
    const parsed = JSON.parse(payload) as LiveCaptureResult
    if (!parsed || typeof parsed !== "object" || typeof parsed.ok !== "boolean")
      return null
    return parsed
  } catch {
    // Extension without live capture support returns plain HTML or
    // errors: callers fall back to the HTTP transport below.
    return null
  }
}

async function closeLiveCaptureSession(playerUrl: string): Promise<void> {
  await invokePlayerCapture(playerUrl, { action: "close" })
}

function fileIdFromPlaylistUrl(playlistUrl: string): string {
  try {
    const match = new URL(playlistUrl).pathname.match(/\/playlist\/([^/]+)\//)
    return match?.[1] ?? ""
  } catch {
    return ""
  }
}

async function processCapturedPlaylist(
  captured: LiveCapturePlaylist,
  playerUrl: string,
  fileId: string,
  playerOrigin: string
): Promise<string | null> {
  setClientEnvHash(captured.envHash || captured.headers["x-client-env"])
  const origin = captured.origin || playerOrigin
  let decrypted: string
  try {
    decrypted = decryptPlaylistFromHeaders({
      body: captured.body,
      headers: captured.headers,
      harden: captured.harden,
      hardenShadow: captured.hardenShadow,
      origin
    })
  } catch (error) {
    console.warn("[avs] live playlist decrypt failed:", error)
    return null
  }

  const parsedClock = parseKwT(captured.kwT)
  const clock: KwClock & { playlistUrl?: string } = {
    serverEpoch: parsedClock.serverEpoch,
    loadMs: parsedClock.loadMs ?? Date.now(),
    playlistUrl: captured.playlistUrl || undefined
  }
  const b3 = segKeyB3(clock.serverEpoch, clock.loadMs)

  const slots = extractStreamKeySlots(decrypted)
  const resolved = await resolveKeysFromCacheAndText(decrypted, slots, fileId)
  if (resolved.missing.length) {
    if (!captured.kw) return null
    const kwBytes = new TextEncoder().encode(captured.kw)
    const proofEntries: {
      slot: StreamKeySlot
      proof: string
      half1: string
    }[] = []
    for (const slot of resolved.missing) {
      const { proof, half1 } = proofForSegId(kwBytes, slot.segId, b3)
      if (!proof) return null
      proofEntries.push({ slot, proof, half1 })
    }
    const env = captured.envHash || clientEnvHash || ""
    const captureResult = await invokePlayerCapture(playerUrl, {
      action: "segKeys",
      expectedKw: captured.kw,
      segKeys: proofEntries.map((entry) => ({
        url: entry.slot.uri,
        proof: entry.proof,
        ...(env ? { env } : {})
      })),
      timeoutMs: 30_000
    })
    const fetchedKeys = new Map<number, Uint8Array>()
    if (captureResult?.ok && captureResult.segKeys) {
      // Results are returned in request order, which also handles a
      // playlist that references the same key URI multiple times.
      for (
        let index = 0;
        index < Math.min(proofEntries.length, captureResult.segKeys.length);
        index++
      ) {
        const result = captureResult.segKeys[index]
        const entry = proofEntries[index]
        if (!result?.ok || !result.data || !entry) continue
        const key = unwrapSegKey(
          kwBytes,
          entry.slot.segId,
          entry.half1,
          b3,
          base64ToBytes(result.data)
        )
        if (key && key.length === 16) fetchedKeys.set(entry.slot.index, key)
      }
    } else if (captureResult && !captureResult.ok) {
      console.warn(
        "[avs] live seg-key capture failed:",
        captureResult.error,
        captureResult.diag ?? ""
      )
    }

    const stillMissing = resolved.missing.filter(
      (slot) => !fetchedKeys.has(slot.index)
    )
    if (stillMissing.length) {
      const direct = await fetchMissingKeysViaProof(
        stillMissing,
        captured.kw,
        b3,
        origin
      )
      for (const [index, key] of direct) fetchedKeys.set(index, key)
    }
    if (!fetchedKeys.size) return null
    const playlistBase = captured.playlistUrl || `${origin}/`
    const validatedKeys = await validateFetchedKeys(
      decrypted,
      playlistBase,
      slots,
      fetchedKeys,
      env || undefined
    )
    if (!validatedKeys.size) return null
    await writeCachedSegKeys(
      resolved.missing
        .filter((slot) => validatedKeys.has(slot.index))
        .map((slot) => ({
          fileId,
          index: slot.index,
          key: validatedKeys.get(slot.index) as Uint8Array
        }))
    )
    const finalResolved = await resolveKeysFromCacheAndText(
      decrypted,
      slots,
      fileId,
      validatedKeys
    )
    if (finalResolved.missing.length) return null
    await writeCachedPlaylist(fileId, captured.kw, decrypted, clock)
    return finalResolved.text
  }

  await writeCachedPlaylist(fileId, captured.kw, decrypted, clock)
  return resolved.text
}

async function tryLiveCapturePlaylist(
  playerUrl: string,
  urlFileId: string,
  origin: string
): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await invokePlayerCapture(playerUrl, {
      action: "playlist",
      timeoutMs: 30_000
    })
    if (!result?.ok || !result.playlist) {
      if (result) {
        console.warn(
          "[avs] live playlist capture unavailable:",
          result.error,
          result.diag ?? ""
        )
        await closeLiveCaptureSession(playerUrl)
      }
      return null
    }
    const fileId =
      urlFileId || fileIdFromPlaylistUrl(result.playlist.playlistUrl)
    if (!fileId) {
      await closeLiveCaptureSession(playerUrl)
      return null
    }
    let resolved: string | null
    try {
      resolved = await processCapturedPlaylist(
        result.playlist,
        playerUrl,
        fileId,
        origin
      )
    } catch (error) {
      console.warn("[avs] live playlist processing failed:", error)
      await closeLiveCaptureSession(playerUrl)
      return null
    }
    if (resolved) {
      await closeLiveCaptureSession(playerUrl)
      return resolved
    }
  }
  await closeLiveCaptureSession(playerUrl)
  return null
}

export async function resolvePlayerPlaylist(
  playerUrl: string
): Promise<string> {
  if (!(await initAvsCore())) {
    throw new Error("avs-core unlock failed")
  }

  const playerUrlObj = new URL(playerUrl)
  const origin = playerUrlObj.origin
  const urlFileId = playerUrlObj.pathname.split("/").filter(Boolean).pop() ?? ""

  // Fast path: decrypted playlist cached per player file id plus
  // cached seg-keys per key-group index. When every group is
  // present, replay needs zero network, zero capture and zero
  // renderer cache growth.
  if (urlFileId) {
    const cached = await readCachedPlaylist(urlFileId)
    if (cached) {
      const slots = extractStreamKeySlots(cached.text)
      const resolved = await resolveKeysFromCacheAndText(
        cached.text,
        slots,
        urlFileId
      )
      if (!resolved.missing.length) return resolved.text
      // Try the proof fetch once with the cached kw; stale tokens
      // fail here and drop the entry so a fresh capture runs.
      if (cached.kw) {
        const b3 = segKeyB3(
          cached.kwServerEpoch ?? null,
          cached.kwLoadMs ?? Date.now()
        )
        const fetched = await fetchMissingKeysViaProof(
          resolved.missing,
          cached.kw,
          b3,
          origin
        )
        if (fetched.size) {
          const validated = await validateFetchedKeys(
            cached.text,
            cached.playlistUrl || `${origin}/`,
            slots,
            fetched,
            clientEnvHash ?? undefined
          )
          if (validated.size) {
            await writeCachedSegKeys(
              resolved.missing
                .filter((slot) => validated.has(slot.index))
                .map((slot) => ({
                  fileId: urlFileId,
                  index: slot.index,
                  key: validated.get(slot.index) as Uint8Array
                }))
            )
            const retry = await resolveKeysFromCacheAndText(
              cached.text,
              slots,
              urlFileId,
              validated
            )
            if (!retry.missing.length) return retry.text
          }
        }
      }
      await deleteCachedPlaylist(urlFileId)
    }
  }

  // Primary fresh flow: live rendered player session (playlist +
  // seg-keys in-frame with the session's own `_avsKw` and env).
  const liveResult = await tryLiveCapturePlaylist(playerUrl, urlFileId, origin)
  if (liveResult) return liveResult

  // Fallback: background/tab HTTP transport with avs-core pv
  // evaluation and proof fetches.
  return resolvePlayerPlaylistViaHttp(playerUrl)
}

async function resolvePlayerPlaylistViaHttp(
  playerUrl: string
): Promise<string> {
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
  const htmlFetchedAt = Date.now()
  const readClock = (sourceHtml: string, fetchedAt: number): KwClock => {
    try {
      const extracted = extractPlayerInfo(sourceHtml)
      return {
        serverEpoch: extracted.avsKwT ?? null,
        loadMs: extracted.avsKwTLoadMs ?? fetchedAt
      }
    } catch {
      return { serverEpoch: null, loadMs: fetchedAt }
    }
  }
  let kwClock = readClock(html, htmlFetchedAt)

  const info = extractPlayerInfo(html)
  const id = info.id
  if (!id) throw new Error("player fetch failed: không tìm thấy id player")

  const harden = info.harden
  const hardenShadow = info.hardenShadow
  const rawAvsSk = info.avsSk ?? ""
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
    console.warn(
      "[avs] evalPv threw, falling back to harvested headers:",
      error
    )
  }
  pv ??= headers["x-avs-pv"] || undefined
  if (!pv) {
    // Evaluator could not model this player version: fall back to
    // a real tab and harvest pv/sk/kw from its page globals.
    const tabRes = await fetchViaExtension(playerUrl, { forceTab: true })
    if (tabRes.status >= 200 && tabRes.status < 300) {
      headers = { ...headers, ...tabRes.headers }
      html = tabRes.data as string
      kwClock = readClock(html, Date.now())
      pv = headers["x-avs-pv"] || undefined
      transformedSk ??= headers["x-avs-sk"] || undefined
    }
  }
  if (!pv) throw new Error("player fetch failed: không sinh được tham số pv")
  setClientEnvHash(headers["x-client-env"])

  // The kw must come from the same source as the pv/token pair:
  // seg-key tokens are bound to the session that minted them, and
  // _avsKw rotates per HTML response. When pv came from evaluating
  // the fetched HTML, the kw in that same HTML is the matching one
  // (headers harvested by a tab transport belong to the rendered
  // frame's session, whose fetch() body is a different response).
  // When pv came from harvested tab globals, their kw matches.
  let kw: string | undefined
  try {
    const kwInfo = extractPlayerInfo(html)
    kwClock = {
      serverEpoch: kwInfo.avsKwT ?? kwClock.serverEpoch,
      loadMs: kwInfo.avsKwTLoadMs ?? kwClock.loadMs
    }
    kw = pvFromEval
      ? (kwInfo.avsKw ?? undefined)
      : headers["x-avs-kw"] || kwInfo.avsKw || undefined
  } catch {
    kw = headers["x-avs-kw"]
  }
  let kwFromTab = !pvFromEval && Boolean(headers["x-avs-kw"])

  const buildPlaylist = (): string =>
    buildPlaylistUrl(
      playerUrl,
      id,
      transformedSk || headers["x-avs-sk"] || rawAvsSk || queryToken,
      pv as string
    )

  let playlistUrl = buildPlaylist()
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
      if (typeof warm.data === "string") {
        html = warm.data
        kwClock = readClock(html, Date.now())
      }
      if (warm.headers["x-avs-pv"]) pv = warm.headers["x-avs-pv"]
      if (warm.headers["x-avs-sk"]) transformedSk = warm.headers["x-avs-sk"]
      if (warm.headers["x-avs-kw"]) {
        kw = warm.headers["x-avs-kw"]
        kwFromTab = true
      }
      if (warm.headers["x-client-env"]) {
        setClientEnvHash(warm.headers["x-client-env"])
        playlistHeadersInit = { "X-Client-Env": clientEnvHash as string }
      }
      playlistUrl = buildPlaylist()
    }
    playlistResult = await fetchViaExtensionRetry(playlistUrl, {
      headers: playlistHeadersInit
    })
  }
  const { data: bodyRaw, headers: plHeaders, status: plStatus } = playlistResult
  const body = bodyRaw as string
  if (plStatus < 200 || plStatus >= 300) {
    throw new Error(
      `playlist fetch failed: ${plStatus} cf-mitigated=${plHeaders["cf-mitigated"] ?? ""} ${body.slice(0, 200)}`
    )
  }

  setClientEnvHash(plHeaders["x-client-env"])

  const origin = new URL(playlistUrl).origin
  const decrypted = decryptPlaylistFromHeaders({
    body,
    headers: plHeaders,
    harden,
    hardenShadow,
    origin
  })

  // Resolve seg-keys now (like Android): use cached keys, then
  // proof fetch, then harvest the rendered tab kw and retry once.
  const slots = extractStreamKeySlots(decrypted)
  let resolved = await resolveKeysFromCacheAndText(decrypted, slots, id)
  if (resolved.missing.length && kw) {
    const b3 = segKeyB3(kwClock.serverEpoch, kwClock.loadMs)
    const fetched = await fetchMissingKeysViaProof(
      resolved.missing,
      kw,
      b3,
      origin
    )
    if (fetched.size) {
      const validated = await validateFetchedKeys(
        decrypted,
        playlistUrl,
        slots,
        fetched,
        clientEnvHash ?? undefined
      )
      if (validated.size) {
        await writeCachedSegKeys(
          resolved.missing
            .filter((slot) => validated.has(slot.index))
            .map((slot) => ({
              fileId: id,
              index: slot.index,
              key: validated.get(slot.index) as Uint8Array
            }))
        )
        resolved = await resolveKeysFromCacheAndText(
          decrypted,
          slots,
          id,
          validated
        )
      }
    }
  }
  if (resolved.missing.length && !kwFromTab) {
    // The kw extracted from a background-fetched HTML is rotated
    // per response and may not match the session the seg-key
    // tokens were minted for (proofs rejected). Harvest the
    // rendered tab's kw and retry once.
    const tabInfo = await harvestTabKw(playerUrl)
    if (tabInfo?.kw && tabInfo.kw !== kw) {
      console.warn(
        "[avs] seg-key proofs rejected with background kw, harvested kw from player tab"
      )
      kw = tabInfo.kw
      kwClock = tabInfo.clock
      kwFromTab = true
      const b3 = segKeyB3(kwClock.serverEpoch, kwClock.loadMs)
      const fetched = await fetchMissingKeysViaProof(
        resolved.missing,
        kw,
        b3,
        origin
      )
      if (fetched.size) {
        const validated = await validateFetchedKeys(
          decrypted,
          playlistUrl,
          slots,
          fetched,
          clientEnvHash ?? undefined
        )
        if (validated.size) {
          await writeCachedSegKeys(
            resolved.missing
              .filter((slot) => validated.has(slot.index))
              .map((slot) => ({
                fileId: id,
                index: slot.index,
                key: validated.get(slot.index) as Uint8Array
              }))
          )
          resolved = await resolveKeysFromCacheAndText(
            decrypted,
            slots,
            id,
            validated
          )
        }
      }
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
      setClientEnvHash(warm.headers["x-client-env"])
    } catch {
      // No env available; chunk requests will surface the origin error.
    }
  }

  // Cache the decrypted playlist (original seg-key URIs) plus the
  // session kw, so the next play of this file skips the player
  // fetch, pv evaluation and envelope decryption entirely. Only
  // cache when every key resolved: an unresolved playlist would
  // repeat the same failing proofs on every play.
  if (kw && resolved.missing.length === 0)
    await writeCachedPlaylist(id, kw, decrypted, {
      ...kwClock,
      playlistUrl
    })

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

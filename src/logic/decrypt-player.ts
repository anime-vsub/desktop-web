/* eslint-disable @typescript-eslint/no-non-null-assertion --
   indexed accesses below are bounds-checked by construction,
   ported from the reference implementation in run.ts */
import type { GetOption } from "client-ext-animevsub-helper"
import { Http } from "client-ext-animevsub-helper"

/**
 * Player v1.35+ playlist resolution + decryption, ported from the
 * standalone TS reference (animevietsub-decrypt-new/run.ts + pv.ts).
 *
 * Flow: fetch the player page -> extract id/token -> compute `pv`
 * from the page's inline script -> fetch the playlist (envelope
 * encrypted: scrambled _t payload + AES-GCM) -> decrypt to a plain
 * m3u8 whose segment URLs may still be placeholders that
 * decryptSegmentUrl() resolves one by one.
 *
 * The player page is fetched from a real tab (forceTab) so its own
 * script can compute pv with real layout metrics and transform the
 * token; the extension harvests both into x-avs-pv / x-avs-sk response
 * headers. The playlist is fetched from a tab on the same origin too:
 * the harvested pair is bound to that session, and a background fetch
 * (different Sec-Fetch metadata) is rejected as "Invalid session".
 * If a challenge still triggers, the extension fails the request and
 * opens the page focused instead.
 */

const PV_SCRIPT = /_avsPv/

export function extractPv(html: string): string {
  const direct =
    /_avsPv\s*=\s*["']([0-9a-z-]+\.[0-9a-z-]+)["']/.exec(html)?.[1]
  if (direct) return direct

  const scripts = [
    ...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)
  ].map((m) => m[1] ?? "")

  const doc = new DOMParser().parseFromString(html, "text/html")
  const sandbox: Record<string, unknown> = {}

  for (const source of scripts) {
    if (!PV_SCRIPT.test(source)) continue
    try {
       
      // eslint-disable-next-line no-new-func
      const runner = new Function(
        "window",
        "document",
        `"use strict";${source}`
      )
      runner(sandbox, doc)
    } catch {
      // Broken script: try the next one.
    }
    const pv = sandbox._avsPv
    if (typeof pv === "string" && /^[0-9a-z-]+\.[0-9a-z-]+$/.test(pv)) return pv
  }
  return ""
}

function f2(value: string) {
  const seed = ((): number => {
    let hash = 2166136261
    for (let index = 0; index < value.length; index++) {
      hash = (hash ^ (value.charCodeAt(index) & 255)) >>> 0
      hash = Math.imul(hash, 16777619) >>> 0
    }
    return hash >>> 0
  })()
  let state = seed >>> 0 || 1

  return () => {
    state ^= state << 13
    state >>>= 0
    state ^= state >>> 17
    state >>>= 0
    state ^= state << 5
    return (state >>>= 0)
  }
}

function f3(data: ArrayBuffer, permKey: string, permSalt: string) {
  const data2 = data instanceof Uint8Array ? data : new Uint8Array(data)
  const length = data2.length
  const newData = new Uint8Array(length)
  if (length === 0) {
    return newData.buffer
  }

  const generateShuff = f2(permKey + "|" + permSalt)
  const bufferIndex = ((): Uint32Array => {
    const buffer = new Uint32Array(length)
    for (let index = 0; index < length; index++) {
      buffer[index] = index
    }
    for (let index = length - 1; index > 0; index--) {
      const shuf = generateShuff() % (index + 1)
      const val = buffer[index]!
      buffer[index] = buffer[shuf]!
      buffer[shuf] = val!
    }
    return buffer
  })()

  let shuff = 0
  for (let index = 0; index < length; index++) {
    if (!(3 & index)) {
      shuff = generateShuff()
    }
    newData[bufferIndex[index]!] =
      data2[index]! ^ ((shuff >>> (8 * (3 & index))) & 255)
  }
  return newData.buffer
}

function f4(token: string) {
  token = token.replace(/-/g, "+").replace(/_/g, "/")
  token += "==".slice(0, (4 - (token.length % 4)) % 4)

  const tokenDecoded = atob(token)

  const buffer = new Uint8Array(tokenDecoded.length)
  for (let index = 0; index < tokenDecoded.length; index++) {
    buffer[index] = tokenDecoded.charCodeAt(index)
  }
  if (buffer.length < 11) {
    throw new Error("Envelope too short")
  }
  if (
    buffer[0] !== 85 ||
    buffer[1] !== 83 ||
    buffer[2] !== 68 ||
    buffer[3] !== 75
  ) {
    throw new Error("Bad magic")
  }
  if (buffer[4] !== 1) {
    throw new Error("Unsupported envelope version: " + buffer[4])
  }
  const payloadLength = (buffer[5]! << 8) ^ buffer[6]!
  if (buffer.length < 7 + payloadLength + 4) {
    throw new Error("Envelope length mismatch")
  }
  const payload = buffer.subarray(7, 7 + payloadLength)

  let text = ""
  for (let index = 0; index < payload.length; index++) {
    text += String.fromCharCode(payload[index]!)
  }
  text = decodeURIComponent(escape(text))
  return JSON.parse(text) as Record<string, string>
}

function f7(nunm: number) {
  return (Math.imul(nunm, 1664525) + 1013904223) >>> 0
}

export function descrambleContent(content: string, etag: string) {
  try {
    const lines = content.split("")
    const length = lines.length
    let state = parseInt(etag.substring(0, 8), 16) >>> 0

    const swaps: [number, number][] = []
    for (let index = length - 1; index > 0; index--) {
      state = f7(state)
      swaps.push([index, state % (index + 1)])
    }
    for (let index = swaps.length - 1; index >= 0; index--) {
      const [a, b] = swaps[index]!
      const tmp = lines[a]!
      lines[a] = lines[b]!
      lines[b] = tmp
    }
    return lines.join("")
  } catch {
    return content
  }
}

function f10(data: string) {
  const splitted = data.split(".")
  if (splitted.length !== 3) {
    return ""
  }

  let base64 = splitted[1]!.replace(/-/g, "+").replace(/_/g, "/")
  for (; base64.length % 4; ) {
    base64 += "="
  }
  try {
    const parsed = JSON.parse(atob(base64)) as { jti?: string }
    const jti = parsed && parsed.jti
    if (!jti) return ""

    let str = ""
    for (let index = 0; index < jti.length; index++) {
      if (index % 2 === 1) {
        str += jti[index]
      }
    }
    return str
  } catch {
    return ""
  }
}

function transferStag(stag: string) {
  let transferred = stag.replace(/-/g, "+").replace(/_/g, "/")
  transferred += "==".slice(0, (4 - (transferred.length % 4)) % 4)

  const decoded = atob(transferred)
  const buffer = new Uint8Array(decoded.length)
  for (let i = 0; i < decoded.length; i++) {
    buffer[i] = decoded.charCodeAt(i)
  }
  return buffer
}

interface PermuteOptions {
  enable: boolean
  permKey: string
  permSalt: string
}

async function cryptoDecrypt(
  algorithm: { name: string; iv?: Uint8Array },
  key: CryptoKey,
  data: Uint8Array,
  perm: PermuteOptions,
  harden: boolean
): Promise<ArrayBuffer> {
  if (!harden) return crypto.subtle.decrypt(algorithm, key, data)

  const methodName = algorithm.name
  const permEnabled =
    perm.enable &&
    (methodName === "AES-GCM" || methodName === "AES-CTR")
  if (!permEnabled) return crypto.subtle.decrypt(algorithm, key, data)

  try {
    const decrypted = await crypto.subtle.decrypt(algorithm, key, data)
    return f3(decrypted, perm.permKey, perm.permSalt)
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "OperationError" || /tag/i.test(error.message))
    ) {
      const length = Math.max(0, data.byteLength - 16)
      const prng = f2(
        `${methodName}:${perm.permKey}:${perm.permSalt}:${length}:noise`
      )
      const buffer = new Uint8Array(length)
      let word = 0
      for (let index = 0; index < length; index++) {
        if (!(3 & index)) {
          word = prng()
        }
        buffer[index] = (word >>> (8 * (3 & index))) & 255
      }
      return buffer.buffer
    }
    throw error
  }
}

async function f9(
  content: string,
  stag: string,
  etag: string,
  custom: string,
  id: string,
  harden: boolean,
  hardenShadow: boolean
) {
  const stagTransferred = transferStag(stag)
  const importKey = await crypto.subtle.importKey(
    "raw",
    stagTransferred,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )

  // No _avsEnvSnapshot function exists outside the player page itself,
  // so the sequence value is always 0 (same as the reference port).
  const seqValue = 0
  const v67 = harden && !hardenShadow ? seqValue : 0
  const mergeKey = new TextEncoder().encode(
    harden ? `${custom}:${id}:${etag}:${v67}` : `${custom}:${id}:${etag}`
  )
  const keySigned = await crypto.subtle.sign("HMAC", importKey, mergeKey)
  const keyImported = await crypto.subtle.importKey(
    "raw",
    keySigned,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  )

  const decrypted = await cryptoDecrypt(
    { name: "AES-GCM", iv: stagTransferred.slice(0, 12) },
    keyImported,
    transferStag(content),
    { enable: true, permKey: etag, permSalt: id },
    harden
  )
  return new TextDecoder().decode(decrypted)
}

async function fetchViaExtension(
  url: string,
  forceTab = false
): Promise<{ data: string; headers: Record<string, string>; status: number }> {
  const res = await Http.get({ url, forceTab } as GetOption)
  return {
    data: res.data as string,
    headers: res.headers,
    status: res.status
  }
}

async function avsDecryptM3u8(
  url: string,
  harden: boolean,
  hardenShadow: boolean
): Promise<string> {
  // Same tab context as the player page fetch above: the harvested
  // pv/token pair is bound to that session, and a background fetch
  // (different Sec-Fetch metadata) gets "Invalid session" back.
  const { data: body, headers, status } = await fetchViaExtension(url, true)
  if (status < 200 || status >= 300) {
    throw new Error(
      `playlist fetch failed: ${status} cf-mitigated=${headers["cf-mitigated"] ?? ""} ${body.slice(0, 200)}`
    )
  }

  const envelope = headers["x-envelope"] ?? ""
  let stag: string, etag: string, id: string, custom: string
  if (envelope) {
    const data = f4(envelope)
    stag = data.cn || ""
    etag = data.sk || ""
    id = data.ts || "0"
    custom = data.uid || "anon"
  } else {
    stag = headers["x-edge-tag"] ?? ""
    etag = headers["x-cache-node"] ?? ""
    id = headers["x-request-trace"] ?? "0"
    custom = decodeURIComponent(headers["x-proxy-digest"] ?? "anon")
  }

  const lines = body.split("\n")

  if (
    !lines.some(
      (line) =>
        !line.startsWith("#") &&
        line.trim() !== "" &&
        /[?&]_c=[0-9]+/.test(line)
    )
  ) {
    return lines.join("\n")
  }
  if (!stag) return lines.join("\n")
  if (!etag) return lines.join("\n")

  const header: string[] = []
  let content = lines
    .map((line) => {
      if (line.startsWith("#") || line.trim() === "") {
        if (
          !/^#EXTINF:/.test(line) &&
          !/^#EXT-X-ENDLIST/.test(line) &&
          !/^#EXT-X-KEY/.test(line)
        ) {
          header.push(line)
        }
        return ""
      }
      const match = line.match(/[?&]_t=([^&\s]+)/)
      return match?.[1] ?? ""
    })
    .join("")

  if (!content) return lines.join("\n")

  if (harden) {
    content = descrambleContent(content, etag)
  }

  let newContent = await f9(content, stag, etag, custom, id, harden, hardenShadow)

  const origin = new URL(url).origin
  newContent = newContent
    .split("\n")
    .map((line) => {
      if (line.startsWith("#") || line.trim() === "") return line
      return line.startsWith("/") ? origin + line : line
    })
    .join("\n")

  return header.join("\n") + "\n" + newContent
}

export async function resolvePlayerPlaylist(playerUrl: string): Promise<string> {
  // Fetch inside a real tab on the player origin: the page's own script
  // computes _avsPv from real layout metrics and transforms the token
  // into _avsSk; the extension harvests both into response headers.
  // Recomputing them from the raw HTML gets the layout-dependent part
  // of pv wrong and the server rejects the session.
  const { data: html, status, headers } = await fetchViaExtension(
    playerUrl,
    true
  )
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

  const pv = headers["x-avs-pv"] || extractPv(html)
  if (!pv) throw new Error("player fetch failed: không sinh được tham số pv")

  const urlPlaylist = new URL(playerUrl)
  urlPlaylist.pathname = `/playlist/${id}/playlist.m3u8`
  urlPlaylist.search = new URLSearchParams({
    token: headers["x-avs-sk"] || rawAvsSk || queryToken,
    fc,
    pv
  }).toString()

  return avsDecryptM3u8(urlPlaylist.toString(), harden, hardenShadow)
}

const SEGMENT_KEY_CACHE = new Map<string, CryptoKey>()

/**
 * Resolve a placeholder segment URL (`/hls/{fileId}.ts?e=...&i=...`)
 * to the real media URL. Non-placeholder URLs are returned unchanged.
 */
export async function decryptSegmentUrl(
  url: string,
  sessionKey = ""
): Promise<string> {
  const segmentUrl = new URL(url)
  const filenameMatch = /\/hls\/([0-9a-f]{24})\.ts(?:$|\?)/i.exec(
    segmentUrl.pathname
  )
  if (!filenameMatch) return url

  const fileId = filenameMatch[1]!
  const paramE = segmentUrl.searchParams.get("e")
  const paramI = parseInt(segmentUrl.searchParams.get("i") ?? "", 10)
  if (!paramE || !Number.isFinite(paramI) || paramI < 0) {
    throw new Error("bad_i_param")
  }

  const decodedKey = sessionKey || f10(segmentUrl.searchParams.get("token") ?? "")
  if (!decodedKey) throw new Error("missing segment session key")

  const cacheId = `${fileId}|${decodedKey}`
  let key = SEGMENT_KEY_CACHE.get(cacheId)
  if (!key) {
    const encoder = new TextEncoder()
    const hmacKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(decodedKey),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    )
    const signed = await crypto.subtle.sign(
      "HMAC",
      hmacKey,
      encoder.encode("url-cipher|" + fileId)
    )
    key = await crypto.subtle.importKey(
      "raw",
      signed,
      { name: "AES-CTR" },
      false,
      ["decrypt"]
    )
    SEGMENT_KEY_CACHE.set(cacheId, key)
  }

  const counter = new Uint8Array(16)
  counter[12] = (paramI >>> 24) & 255
  counter[13] = (paramI >>> 16) & 255
  counter[14] = (paramI >>> 8) & 255
  counter[15] = paramI & 255

  let base64 = paramE.replace(/-/g, "+").replace(/_/g, "/")
  for (; base64.length % 4; ) {
    base64 += "="
  }
  const buff = atob(base64)
  const data = new Uint8Array(buff.length)
  for (let index = 0; index < buff.length; index++) {
    data[index] = buff.charCodeAt(index)
  }

  const output = await crypto.subtle.decrypt(
    { name: "AES-CTR", counter, length: 64 },
    key,
    data
  )

  return new TextDecoder().decode(new Uint8Array(output))
}

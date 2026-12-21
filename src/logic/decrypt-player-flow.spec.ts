import { beforeEach, describe, expect, test, vi } from "vitest"

import { getClientEnvHash, resolvePlayerPlaylist } from "./decrypt-player"

const mocks = vi.hoisted(() => {
  const store = new Map<string, unknown>()
  return {
    store,
    httpGet: vi.fn(),
    decryptPlaylistFromHeaders: vi.fn(),
    makeSegProof: vi.fn(
      (_kw: Uint8Array, _id: string, _nonce: Uint8Array, b3?: string) =>
        b3 ? `2.${b3}.proofHalf1B64.proofHalf2` : "proofHalf1B64.proofHalf2"
    ),
    segKeyId: vi.fn((url: string) => {
      const match = url.match(/\/seg-key\/([^/?#]+)/)
      return match?.[1]
    }),
    unwrapSegKey: vi.fn(
      (
        _kw: Uint8Array,
        _id: string,
        _n: string,
        _b3: string,
        resp: Uint8Array
      ) => (resp.length === 16 ? resp : undefined)
    ),
    validateMediaKey: vi.fn(() => true),
    extractAvsKw: vi.fn(),
    evalPv: vi.fn()
  }
})

vi.mock("client-ext-animevsub-helper", () => ({
  Http: {
    get: mocks.httpGet,
    post: vi.fn()
  }
}))

vi.mock("idb-keyval", () => ({
  get: vi.fn(async (key: string) => mocks.store.get(key)),
  set: vi.fn(async (key: string, value: unknown) => {
    mocks.store.set(key, value)
  }),
  del: vi.fn(async (key: string) => {
    mocks.store.delete(key)
  }),
  entries: vi.fn(async () => [...mocks.store.entries()])
}))

vi.mock("./avs-wasm", () => ({
  initAvsCore: vi.fn(async () => true),
  decryptPlaylistFromHeaders: mocks.decryptPlaylistFromHeaders,
  decryptSegmentUrlWasm: vi.fn((url: string) => url),
  descrambleContent: vi.fn((text: string) => text),
  evalPv: mocks.evalPv,
  extractPlayerInfo: vi.fn((html: string) => {
    const id = /const id = "([^"]+)"/.exec(html)?.[1] ?? null
    const token = /avsToken = "([^"]+)"/.exec(html)?.[1] ?? null
    return {
      id,
      sid: null,
      token,
      avsSk: token,
      avsKw: mocks.extractAvsKw(html) ?? null,
      avsKwT: null,
      avsKwTLoadMs: null,
      harden: true,
      hardenShadow: true
    }
  }),
  makeSegProof: mocks.makeSegProof,
  segKeyB3: vi.fn((serverEpoch: number | null | undefined) =>
    serverEpoch ? "b3token" : ""
  ),
  segProofHalf1: vi.fn((proof: string, b3: string) => {
    const parts = proof.split(".")
    if (b3 && parts.length === 4 && parts[0] === "2") return parts[2] ?? ""
    return parts[0] ?? ""
  }),
  validateMediaKey: mocks.validateMediaKey,
  playlistKeySlots: vi.fn((text: string) => {
    const seen = new Map<string, number>()
    const slots: { uri: string; index: number; segId: string }[] = []
    for (const match of text.matchAll(/#EXT-X-KEY:[^\n]*URI="([^"]+)"/g)) {
      const uri = match[1]
      if (seen.has(uri)) continue
      const index = slots.length
      seen.set(uri, index)
      slots.push({
        uri,
        index,
        segId: mocks.segKeyId(uri) ?? ""
      })
    }
    return slots
  }),
  buildPlaylistUrl: vi.fn(
    (playerUrl: string, fileId: string, token: string, pv: string) => {
      const origin = new URL(playerUrl).origin
      return `${origin}/playlist/${fileId}/playlist.m3u8?token=${encodeURIComponent(token)}&pv=${encodeURIComponent(pv)}`
    }
  ),
  segKeyRequestHeaders: vi.fn((proof?: string, env?: string) => ({
    ...(proof ? { "X-Seg-Proof": proof } : {}),
    ...(env ? { "X-Client-Env": env } : {})
  })),
  segKeyId: mocks.segKeyId,
  unwrapSegKey: mocks.unwrapSegKey
}))

const FILE_ID = "0123456789abcdef01234567"
const PLAYER_URL = `https://storage.googleapiscdn.com/player/${FILE_ID}?token=abc`
const SEG_KEY_URI =
  "https://storage.googleapiscdn.com/seg-key/YgYSmRs2IVwEA8GNAAD0OncPghvlspmf?v=1"

const keyBytes = Uint8Array.from({ length: 16 }, (_, index) => 0xa0 + index)
const keyBase64 = btoa(String.fromCharCode(...keyBytes))

const localStore = new Map<string, string>()
const local = {
  getItem: (key: string) => localStore.get(key) ?? null,
  setItem: (key: string, value: string) => {
    localStore.set(key, value)
  },
  removeItem: (key: string) => {
    localStore.delete(key)
  },
  clear: () => {
    localStore.clear()
  }
}

function playerUrl(fileId: string): string {
  return `https://storage.googleapiscdn.com/player/${fileId}?token=abc`
}

function livePlaylistResponse({
  fileId = FILE_ID,
  kw = "test-kw-hex",
  kwT = [1797744414, 1797744355000],
  envHash = "env-hash-123456"
}: {
  fileId?: string
  kw?: string
  kwT?: unknown
  envHash?: string
} = {}) {
  return {
    status: 200,
    url: playerUrl(fileId),
    headers: {},
    data: JSON.stringify({
      ok: true,
      playlist: {
        body: "encrypted-playlist-body",
        headers: {
          "x-envelope": "",
          "x-edge-tag": "tag",
          "x-cache-node": "node",
          "x-request-trace": "1",
          "x-proxy-digest": "anon",
          "x-client-env": envHash
        },
        kw,
        kwT,
        envHash,
        origin: "https://storage.googleapiscdn.com",
        playlistUrl: `https://storage.googleapiscdn.com/playlist/${fileId}/playlist.m3u8?token=x`,
        harden: true,
        hardenShadow: true
      }
    })
  }
}

function closeOk() {
  return {
    status: 200,
    url: PLAYER_URL,
    headers: {},
    data: JSON.stringify({ ok: true })
  }
}

function segmentHeadResponse(url: string) {
  return {
    status: 206,
    url,
    headers: {},
    data: new ArrayBuffer(1024)
  }
}

function capturedLog() {
  return mocks.httpGet.mock.calls
    .map((call) => {
      const request = call[0] as { playerCapture?: { action?: string } }
      return request.playerCapture?.action
    })
    .filter((action): action is string => typeof action === "string")
}

beforeEach(() => {
  vi.stubGlobal("localStorage", local)
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("direct fetch unavailable in tests")
    })
  )
  mocks.store.clear()
  localStore.clear()
  mocks.httpGet.mockReset()
  mocks.decryptPlaylistFromHeaders.mockReset()
  mocks.extractAvsKw.mockReset()
  mocks.evalPv.mockReset()
  mocks.makeSegProof.mockClear()
  mocks.segKeyId.mockClear()
  mocks.unwrapSegKey.mockClear()
  mocks.validateMediaKey.mockReset()
  mocks.validateMediaKey.mockReturnValue(true)
  URL.createObjectURL = vi.fn(() => "blob:test-key") as never
})

describe("resolvePlayerPlaylist live capture", () => {
  test("fetches playlist and seg-keys in the rendered session", async () => {
    const decrypted = `#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}"\n#EXTINF:5,\n/hls/${FILE_ID}.ts?e=x&i=0\n`
    mocks.decryptPlaylistFromHeaders.mockReturnValue(decrypted)
    mocks.httpGet.mockImplementation(
      async (request: {
        playerCapture?: {
          action?: string
          segKeys?: { url: string; proof?: string; env?: string }[]
        }
      }) => {
        if (request.playerCapture?.action === "playlist") {
          return livePlaylistResponse()
        }
        if (request.playerCapture?.action === "segKeys") {
          expect(request.playerCapture.segKeys).toEqual([
            {
              url: SEG_KEY_URI,
              proof: "2.b3token.proofHalf1B64.proofHalf2",
              env: "env-hash-123456"
            }
          ])
          return {
            status: 200,
            url: PLAYER_URL,
            headers: {},
            data: JSON.stringify({
              ok: true,
              segKeys: [
                { url: SEG_KEY_URI, ok: true, status: 200, data: keyBase64 }
              ]
            })
          }
        }
        if (request.playerCapture?.action === "close") return closeOk()
        if ((request as { url?: string }).url?.includes("/hls/")) {
          return segmentHeadResponse((request as { url: string }).url)
        }
        throw new Error("unexpected request")
      }
    )

    const result = await resolvePlayerPlaylist(PLAYER_URL)
    expect(result).toContain("blob:")
    expect(result).not.toContain(SEG_KEY_URI)
    expect(mocks.decryptPlaylistFromHeaders).toHaveBeenCalledWith(
      expect.objectContaining({
        body: "encrypted-playlist-body",
        headers: expect.objectContaining({
          "x-edge-tag": "tag",
          "x-cache-node": "node",
          "x-proxy-digest": "anon",
          "x-request-trace": "1",
          "x-client-env": "env-hash-123456"
        }),
        harden: true,
        hardenShadow: true,
        origin: "https://storage.googleapiscdn.com"
      })
    )
    expect(capturedLog()).toEqual(["playlist", "segKeys", "close"])
    expect(mocks.httpGet.mock.calls[1]?.[0]).toMatchObject({
      playerCapture: {
        action: "segKeys",
        expectedKw: "test-kw-hex"
      }
    })
    expect(getClientEnvHash()).toBe("env-hash-123456")
    expect(local.getItem("avs-client-env-v1")).toBe("env-hash-123456")
    expect(mocks.store.has(`avs-playlist-v2:${FILE_ID}`)).toBe(true)
    expect(mocks.store.has(`avs-segkey-v2:${FILE_ID}:0`)).toBe(true)
  })

  test("cached playlist and seg-key replay makes no network requests", async () => {
    const decrypted = `#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}"\n`
    mocks.store.set(`avs-playlist-v2:${FILE_ID}`, {
      kw: "test-kw-hex",
      text: decrypted,
      exp: Date.now() + 60_000,
      ts: Date.now()
    })
    mocks.store.set(`avs-segkey-v2:${FILE_ID}:0`, {
      key: keyBase64,
      exp: Date.now() + 60_000,
      ts: Date.now()
    })

    const result = await resolvePlayerPlaylist(PLAYER_URL)
    expect(result).toContain("blob:")
    expect(mocks.httpGet).not.toHaveBeenCalled()
    expect(mocks.decryptPlaylistFromHeaders).not.toHaveBeenCalled()
  })

  test("rotated session kw retries a fresh live capture", async () => {
    const fileId = "1123456789abcdef01234567"
    const url = playerUrl(fileId)
    const decrypted = `#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}"\n#EXTINF:5,\n/hls/${fileId}.ts?e=x&i=0\n`
    mocks.decryptPlaylistFromHeaders.mockReturnValue(decrypted)
    const expectedKws: (string | undefined)[] = []
    let playlistCount = 0
    mocks.httpGet.mockImplementation(
      async (request: {
        playerCapture?: { action?: string; expectedKw?: string }
      }) => {
        if (request.playerCapture?.action === "playlist") {
          playlistCount++
          return livePlaylistResponse({
            fileId,
            kw: playlistCount === 1 ? "kw-old" : "kw-new"
          })
        }
        if (request.playerCapture?.action === "segKeys") {
          expectedKws.push(request.playerCapture.expectedKw)
          if (request.playerCapture.expectedKw === "kw-old") {
            return {
              status: 200,
              url,
              headers: {},
              data: JSON.stringify({ ok: false, error: "session-changed" })
            }
          }
          return {
            status: 200,
            url: PLAYER_URL,
            headers: {},
            data: JSON.stringify({
              ok: true,
              segKeys: [
                { url: SEG_KEY_URI, ok: true, status: 200, data: keyBase64 }
              ]
            })
          }
        }
        if (request.playerCapture?.action === "close") return closeOk()
        if ((request as { url?: string }).url?.includes("/hls/")) {
          return segmentHeadResponse((request as { url: string }).url)
        }
        return {
          status: 403,
          url: request.playerCapture ? url : SEG_KEY_URI,
          headers: {},
          data: new ArrayBuffer(0)
        }
      }
    )

    const result = await resolvePlayerPlaylist(url)
    expect(result).toContain("blob:")
    expect(expectedKws).toEqual(["kw-old", "kw-new"])
    expect(playlistCount).toBe(2)
    expect(capturedLog().at(-1)).toBe("close")
    expect(mocks.store.has(`avs-playlist-v2:${fileId}`)).toBe(true)
    expect(mocks.store.has(`avs-segkey-v2:${fileId}:0`)).toBe(true)
  })

  test("falls back to HTTP transport when live capture is unavailable", async () => {
    const fileId = "2123456789abcdef01234567"
    const url = playerUrl(fileId)
    const decrypted = `#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}"\n#EXTINF:5,\n/hls/${fileId}.ts?e=x&i=0\n`
    mocks.evalPv.mockReturnValue({ pv: "pv-value", sk: "sk-value" })
    mocks.extractAvsKw.mockReturnValue("kw-http")
    mocks.decryptPlaylistFromHeaders.mockReturnValue(decrypted)
    const playlistKeysBefore = mocks.store.size
    mocks.httpGet.mockImplementation(
      async (request: {
        url: string
        playerCapture?: { action?: string }
        responseType?: string
      }) => {
        if (request.playerCapture?.action === "playlist") {
          // Old extension ignores playerCapture and returns player HTML.
          return {
            status: 200,
            url,
            headers: {},
            data: `<html><script>const id = "${fileId}"</script></html>`
          }
        }
        if (request.url === url) {
          return {
            status: 200,
            url,
            headers: {},
            data: `<html><script>const id = "${fileId}";avsToken = "token";</script></html>`
          }
        }
        if (request.url.includes("/playlist/")) {
          return {
            status: 200,
            url: request.url,
            headers: {
              "x-edge-tag": "stag",
              "x-cache-node": "etag",
              "x-request-trace": "7",
              "x-proxy-digest": "anon",
              "x-client-env": "env-http-1"
            },
            data: "encrypted-http-playlist"
          }
        }
        if (
          request.url === SEG_KEY_URI &&
          request.responseType === "arraybuffer"
        ) {
          return {
            status: 200,
            url: SEG_KEY_URI,
            headers: {},
            data: keyBytes.buffer.slice(0)
          }
        }
        if (request.url.includes("/hls/")) {
          return segmentHeadResponse(request.url)
        }
        throw new Error(`unexpected request ${request.url}`)
      }
    )

    const result = await resolvePlayerPlaylist(url)
    expect(playlistKeysBefore).toBe(0)
    expect(result).toContain("blob:")
    expect(result).not.toContain(SEG_KEY_URI)
    expect(mocks.decryptPlaylistFromHeaders).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({
          "x-edge-tag": "stag",
          "x-cache-node": "etag",
          "x-request-trace": "7",
          "x-client-env": "env-http-1"
        }),
        origin: "https://storage.googleapiscdn.com"
      })
    )
    expect(getClientEnvHash()).toBe("env-http-1")
    expect(mocks.store.has(`avs-playlist-v2:${fileId}`)).toBe(true)
    expect(mocks.store.has(`avs-segkey-v2:${fileId}:0`)).toBe(true)
  })

  test("does not cache a playlist when seg-keys stay unresolved", async () => {
    const fileId = "3123456789abcdef01234567"
    const url = playerUrl(fileId)
    const decrypted = `#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}"\n#EXTINF:5,\n/hls/${fileId}.ts?e=x&i=0\n`
    mocks.decryptPlaylistFromHeaders.mockReturnValue(decrypted)
    mocks.evalPv.mockReturnValue(undefined)
    mocks.httpGet.mockImplementation(
      async (request: { url: string; playerCapture?: { action?: string } }) => {
        if (request.playerCapture?.action === "playlist") {
          return livePlaylistResponse({ fileId })
        }
        if (request.playerCapture?.action === "segKeys") {
          return {
            status: 200,
            url,
            headers: {},
            data: JSON.stringify({
              ok: true,
              segKeys: [{ url: SEG_KEY_URI, ok: false, status: 403 }]
            })
          }
        }
        if (request.playerCapture?.action === "close") return closeOk()
        if (request.url === url) {
          return { status: 503, url, headers: {}, data: "down" }
        }
        return {
          status: 403,
          url: request.url,
          headers: {},
          data: new ArrayBuffer(0)
        }
      }
    )

    await expect(resolvePlayerPlaylist(url)).rejects.toThrow()
    expect(mocks.store.has(`avs-playlist-v2:${fileId}`)).toBe(false)
    expect(mocks.store.has(`avs-segkey-v2:${fileId}:0`)).toBe(false)
  })

  test("prunes expired playlist and seg-key cache entries on write", async () => {
    const fileId = "4123456789abcdef01234567"
    const url = playerUrl(fileId)
    const decrypted = `#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}"\n#EXTINF:5,\n/hls/${fileId}.ts?e=x&i=0\n`
    mocks.decryptPlaylistFromHeaders.mockReturnValue(decrypted)
    const expired = Date.now() - 1_000
    mocks.store.set("avs-playlist-v2:expired1", {
      kw: "old",
      text: "old",
      exp: expired,
      ts: expired
    })
    mocks.store.set("avs-playlist-v2:expired2", {
      kw: "old",
      text: "old",
      exp: expired,
      ts: expired
    })
    mocks.store.set(`avs-segkey-v2:${fileId}:9`, {
      key: keyBase64,
      exp: expired,
      ts: expired
    })
    mocks.httpGet.mockImplementation(
      async (request: { playerCapture?: { action?: string } }) => {
        if (request.playerCapture?.action === "playlist") {
          return livePlaylistResponse({ fileId })
        }
        if (request.playerCapture?.action === "segKeys") {
          return {
            status: 200,
            url,
            headers: {},
            data: JSON.stringify({
              ok: true,
              segKeys: [
                { url: SEG_KEY_URI, ok: true, status: 200, data: keyBase64 }
              ]
            })
          }
        }
        if (request.playerCapture?.action === "close") return closeOk()
        if ((request as { url?: string }).url?.includes("/hls/")) {
          return segmentHeadResponse((request as { url: string }).url)
        }
        throw new Error("unexpected request")
      }
    )

    const result = await resolvePlayerPlaylist(url)
    expect(result).toContain("blob:")
    expect(mocks.store.has("avs-playlist-v2:expired1")).toBe(false)
    expect(mocks.store.has("avs-playlist-v2:expired2")).toBe(false)
    expect(mocks.store.has(`avs-segkey-v2:${fileId}:9`)).toBe(false)
    expect(mocks.store.has(`avs-playlist-v2:${fileId}`)).toBe(true)
    expect(mocks.store.has(`avs-segkey-v2:${fileId}:0`)).toBe(true)
  })

  test("rejects decoy seg-keys that fail segment validation", async () => {
    const fileId = "6123456789abcdef01234567"
    const url = playerUrl(fileId)
    const decrypted = `#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}"\n#EXTINF:5,\n/hls/${fileId}.ts?e=x&i=0\n`
    mocks.decryptPlaylistFromHeaders.mockReturnValue(decrypted)
    mocks.validateMediaKey.mockReturnValue(false)
    mocks.evalPv.mockReturnValue(undefined)
    mocks.httpGet.mockImplementation(
      async (request: {
        url?: string
        playerCapture?: { action?: string }
      }) => {
        if (request.playerCapture?.action === "playlist") {
          return livePlaylistResponse({ fileId })
        }
        if (request.playerCapture?.action === "segKeys") {
          return {
            status: 200,
            url,
            headers: {},
            data: JSON.stringify({
              ok: true,
              segKeys: [
                { url: SEG_KEY_URI, ok: true, status: 200, data: keyBase64 }
              ]
            })
          }
        }
        if (request.playerCapture?.action === "close") return closeOk()
        if (request.url?.includes("/hls/")) {
          return segmentHeadResponse(request.url)
        }
        return {
          status: 503,
          url: request.url ?? url,
          headers: {},
          data: "down"
        }
      }
    )

    await expect(resolvePlayerPlaylist(url)).rejects.toThrow()
    expect(mocks.validateMediaKey).toHaveBeenCalled()
    expect(mocks.store.has(`avs-playlist-v2:${fileId}`)).toBe(false)
    expect(mocks.store.has(`avs-segkey-v2:${fileId}:0`)).toBe(false)
  })

  test("deduplicates repeated seg-key URIs in one playlist", async () => {
    const fileId = "5123456789abcdef01234567"
    const url = playerUrl(fileId)
    const decrypted = `#EXTM3U
#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}",IV=0x1
#EXTINF:5,
/hls/${fileId}.ts?e=x&i=0
#EXT-X-KEY:METHOD=AES-128,URI="${SEG_KEY_URI}",IV=0x2
#EXTINF:5,
/hls/${fileId}.ts?e=x&i=1
`
    mocks.decryptPlaylistFromHeaders.mockReturnValue(decrypted)
    const segKeyRequests: { url: string; proof?: string; env?: string }[][] = []
    mocks.httpGet.mockImplementation(
      async (request: {
        playerCapture?: {
          action?: string
          segKeys?: { url: string; proof?: string; env?: string }[]
        }
      }) => {
        if (request.playerCapture?.action === "playlist") {
          return livePlaylistResponse({ fileId })
        }
        if (request.playerCapture?.action === "segKeys") {
          segKeyRequests.push(request.playerCapture.segKeys ?? [])
          return {
            status: 200,
            url,
            headers: {},
            data: JSON.stringify({
              ok: true,
              segKeys: [
                { url: SEG_KEY_URI, ok: true, status: 200, data: keyBase64 }
              ]
            })
          }
        }
        if (request.playerCapture?.action === "close") return closeOk()
        if ((request as { url?: string }).url?.includes("/hls/")) {
          return segmentHeadResponse((request as { url: string }).url)
        }
        throw new Error("unexpected request")
      }
    )

    const result = await resolvePlayerPlaylist(url)
    expect(result).toContain("blob:")
    expect(result).not.toContain(SEG_KEY_URI)
    expect(segKeyRequests).toHaveLength(1)
    expect(segKeyRequests[0]).toHaveLength(1)
    expect(mocks.store.has(`avs-segkey-v2:${fileId}:0`)).toBe(true)
    expect(mocks.store.has(`avs-segkey-v2:${fileId}:1`)).toBe(false)
  })
})

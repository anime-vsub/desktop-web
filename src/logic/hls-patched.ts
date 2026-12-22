import type { GetOption } from "client-ext-animevsub-helper"
import { Http } from "client-ext-animevsub-helper"
import type {
  HlsConfig,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderContext,
  LoaderOnProgress,
  LoaderResponse
} from "hls.js"
import Hls from "hls.js"
import { decryptSegmentUrl, getClientEnvHash } from "src/logic/decrypt-player"

function getRequestParameters(
  context: LoaderContext,
  signal: AbortSignal
): RequestInit & { headers: Headers } {
  const initParams: RequestInit & { headers: Headers } = {
    method: "GET",
    mode: "cors",
    credentials: "same-origin",
    signal,
    headers: new self.Headers(Object.assign({}, context.headers))
  }

  if (context.rangeEnd) {
    initParams.headers.set(
      "Range",
      "bytes=" + context.rangeStart + "-" + String(context.rangeEnd - 1)
    )
  }


  return initParams
}

const BYTERANGE = /(\d+)-(\d+)\/(\d+)/

function getByteRangeLength(byteRangeHeader: string): number | undefined {
  const result = BYTERANGE.exec(byteRangeHeader)
  if (result) {
    return parseInt(result[2]) - parseInt(result[1]) + 1
  }
}

// Segment URLs may be placeholders (/hls/{id}.ts?e=...&i=...) that only
// decrypt to the real media URL; the "#animevsub-vsub..." fragment added
// by BrtPlayer's fetchSetup must be preserved for the DNR CORS rules.
async function resolveSegmentUrl(url: string): Promise<string> {
  const hashIndex = url.indexOf("#")
  // The DNR CORS rules key on this fragment suffix; BrtPlayer's
  // fetchSetup no longer mutates context.url, so add it here.
  const hash =
    hashIndex >= 0 ? url.slice(hashIndex) : "#animevsub-vsub_extra"
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url
  try {
    const decrypted = await decryptSegmentUrl(base)
    return (
      (decrypted.startsWith("http")
        ? decrypted
        : new URL(decrypted, base).href) + hash
    )
  } catch {
    return url
  }
}

// Servers sometimes ignore the playlist's BYTERANGE offset and return
// the whole PNG-wrapped segment; drop the 128-byte PNG header then.
// Mirrors trimSegmentHeader in the Android app's api_hidden.
function trimPngWrapper(buf: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(buf)
  if (
    bytes.length > 128 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return buf.slice(128)
  }
  return buf
}

function getContentLength(headers: Headers): number | undefined {
  const contentRange = headers.get("Content-Range")
  if (contentRange) {
    const byteRangeLength = getByteRangeLength(contentRange)
    if (Number.isFinite(byteRangeLength)) {
      return byteRangeLength
    }
  }
  const contentLength = headers.get("Content-Length")
  if (contentLength) {
    return parseInt(contentLength)
  }
}

class FetchError extends Error {
  public code: number
  public details: any
  constructor(message: string, code: number, details: any) {
    super(message)
    this.code = code
    this.details = details
  }
}

export class HlsPatched extends Hls {
  constructor(
    userConfig: Partial<HlsConfig>,
    fetch: (request: Request) => Promise<Response>,
    onSlow?: () => void
  ) {
    super(userConfig)

    this.config.loader = class extends this.config.loader {
      load(
        this: any,
        context: LoaderContext,
        config: LoaderConfiguration,
        callbacks: LoaderCallbacks<LoaderContext>
      ): void {
        const stats = this.stats
        if (stats.loading.start) {
          throw new Error("Loader can only be used once.")
        }
        stats.loading.start = self.performance.now()

        // A reused loader instance can have its controller nulled
        // by destroy(); recreate it so signal access never throws.
        this.controller ??= new AbortController()
        const initParams = getRequestParameters(context, this.controller.signal)
        const onProgress: LoaderOnProgress<LoaderContext> | undefined =
          callbacks.onProgress
        const isArrayBuffer = context.responseType === "arraybuffer"
        const LENGTH = isArrayBuffer ? "byteLength" : "length"
        const { maxTimeToFirstByteMs, maxLoadTimeMs } = config.loadPolicy

        this.context = context
        this.config = config
        this.callbacks = callbacks
        this.request = this.fetchSetup(context, initParams)
        self.clearTimeout(this.requestTimeout)
        config.timeout =
          maxTimeToFirstByteMs && Number.isFinite(maxTimeToFirstByteMs)
            ? maxTimeToFirstByteMs
            : maxLoadTimeMs
        this.requestTimeout = self.setTimeout(() => {
          this.abortInternal()
          callbacks.onTimeout(stats, context, this.response)
        }, config.timeout)

        const now = performance.now()
        resolveSegmentUrl(context.url)
          .then(async (resolvedUrl) => {
            // Chunk segments require the fingerprint env header
            // bound at playlist time. Sending it cross-origin from
            // the app origin triggers a preflight the origin
            // rejects, so fetch CDN segments through the extension
            // (background fetch first; tab transport as fallback)
            // and fall back to a direct fetch on extension failure.
            let isCdn = false
            try {
              isCdn = new URL(resolvedUrl).hostname.endsWith(
                "googleapiscdn.com"
              )
            } catch {
              isCdn = false
            }
            if (!isCdn) return fetch(new Request(resolvedUrl, initParams))
            const headers: Record<string, string> = {}
            initParams.headers.forEach((value, key) => {
              headers[key] = value
            })
            const env = getClientEnvHash()
            if (env) headers["X-Client-Env"] = env
            for (const forceTab of [false, true]) {
              try {
                const res = await Http.get({
                  url: resolvedUrl,
                  forceTab,
                  responseType: "arraybuffer",
                  headers
                } as GetOption)
                const body =
                  res.data instanceof ArrayBuffer
                    ? res.data
                    : (new TextEncoder().encode(String(res.data)).buffer as ArrayBuffer)
                return new Response(body, {
                  status: res.status,
                  headers: res.headers
                })
              } catch {
                // Try the next transport.
              }
            }
            return fetch(new Request(resolvedUrl, initParams))
          })
          .then((response: Response): Promise<string | ArrayBuffer> => {
            this.response = this.loader = response

            const first = Math.max(self.performance.now(), stats.loading.start)

            self.clearTimeout(this.requestTimeout)
            config.timeout = maxLoadTimeMs
            this.requestTimeout = self.setTimeout(
              () => {
                this.abortInternal()
                callbacks.onTimeout(stats, context, this.response)
              },
              maxLoadTimeMs - (first - stats.loading.start)
            )

            if (!response.ok) {
              const { status, statusText } = response
              throw new FetchError(
                statusText || "fetch, bad network response",
                status,
                response
              )
            }
            stats.loading.first = first

            stats.total = getContentLength(response.headers) || stats.total

            if (onProgress && Number.isFinite(config.highWaterMark)) {
              // Deliver the whole frag as a single progress chunk
              // instead of streaming it in highWaterMark pieces:
              // progressive per-chunk AES decrypt fails WebCrypto
              // padding validation on partial chunks, and the
              // software fallback then trims a bogus padding count
              // from the partial chunk, corrupting the TS stream
              // (fragParsingError loops on AES+BYTERANGE playlists).
              return response.arrayBuffer().then((buf) => {
                const data = trimPngWrapper(buf)
                stats.loaded = data.byteLength
                onProgress(stats, context, data, response)
                return new ArrayBuffer(0)
              })
            }

            let data: any

            if (isArrayBuffer) {
              data = response.arrayBuffer().then(trimPngWrapper)
            } else if (context.responseType === "json") {
              data = response.json()
            } else {
              data = response.text()
            }

            return data
          })
          .then((responseData: string | ArrayBuffer) => {
            const dur = performance.now() - now
            if (dur > 14_000) {
              onSlow?.()
            }

            const response = this.response
            if (!response) {
              throw new Error("loader destroyed")
            }
            self.clearTimeout(this.requestTimeout)
            stats.loading.end = Math.max(
              self.performance.now(),
              stats.loading.first
            )
            const total = (responseData as unknown as any)[LENGTH]
            if (total) {
              stats.loaded = stats.total = total
            }

            const loaderResponse: LoaderResponse = {
              url: response.url,
              data: responseData,
              code: response.status
            }

            // eslint-disable-next-line promise/always-return
            if (onProgress && !Number.isFinite(config.highWaterMark)) {
              onProgress(stats, context, responseData, response)
            }

            callbacks.onSuccess(loaderResponse, stats, context, response)
          })
          .catch((error) => {
            self.clearTimeout(this.requestTimeout)
            if (stats.aborted) {
              return
            }
            // CORS errors result in an undefined code. Set it to 0 here to align with XHR's behavior
            // when destroying, 'error' itself can be undefined
            const code: number = !error ? 0 : error.code || 0
            const text: string = !error ? null : error.message
            callbacks.onError(
              { code, text },
              context,
              error ? error.details : null,
              stats
            )
          })
      }
    }
  }
}

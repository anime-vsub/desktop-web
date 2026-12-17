export const labelToQuality: Record<string, string> = {
  HD: "720p",
  SD: "480p"
}
export const servers = {
  DU: "High",
  FB: "Low"
} as const
export const playbackRates = [
  {
    name: "0.5x",
    value: 0.5
  },
  {
    name: "0.75x",
    value: 0.75
  },
  {
    name: "1.0x",
    value: 1
  },
  {
    name: "1.25x",
    value: 1.25
  },
  {
    name: "1.5x",
    value: 1.5
  },
  {
    name: "2.0x",
    value: 2
  }
]

export const DELAY_SAVE_VIEWING_PROGRESS = 30_000 // x4 6s. old is 15s
export const DELAY_SAVE_HISTORY = 7_500 // 7.5s

export const TIMEOUT_GET_LAST_EP_VIEWING_IN_STORE = 5_000 // 5s

export const REGEXP_OLD_HOST_CURL = /animevietsub\.(?:\w+)/i

// @host
export const HOST_CURL = [
  97, 110, 105, 109, 101, 118, 105, 101, 116, 115, 117, 98, 46, 122, 111, 110, 101
]
  .map((val) => String.fromCharCode(val))
  .join("")
// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end// @end
const HTTPS_PREFIX = [104, 116, 116, 112, 115, 58, 47, 47]
  .map((val) => String.fromCharCode(val))
  .join("")

// Dynamic host resolution, mirroring api_hidden's dynamicHost: the
// persisted host wins over the compiled-in fallback, and
// refreshHostCurl() adopts whatever transform.json advertises.
const DYNAMIC_HOST_KEY = "dynamic_host"

function isValidHostCurl(host: string): boolean {
  return (
    /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(host) &&
    host.toLowerCase().includes("animevietsub.")
  )
}

function loadCachedHostCurl(): string {
  try {
    const cached = localStorage.getItem(DYNAMIC_HOST_KEY)
    return cached && isValidHostCurl(cached) ? cached : HOST_CURL
  } catch {
    return HOST_CURL
  }
}

let currentHostCurl = loadCachedHostCurl()

export function getHostCurl(): string {
  return currentHostCurl
}

export let C_URL = HTTPS_PREFIX + currentHostCurl

export function setHostCurl(host: string): boolean {
  const normalized = host.trim().toLowerCase()
  if (!isValidHostCurl(normalized) || normalized === currentHostCurl) {
    return false
  }

  currentHostCurl = normalized
  C_URL = HTTPS_PREFIX + normalized
  try {
    localStorage.setItem(DYNAMIC_HOST_KEY, normalized)
  } catch {
    // Storage unavailable; the in-memory host above still applies.
  }
  return true
}

const TRANSFORM_URL =
  "https://raw.githubusercontent.com/animevsubtv/data-animevsub-ext/master/transform.json"

export async function refreshHostCurl(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const controller = new AbortController()
    timer = setTimeout(() => controller.abort(), 5_000)
    const response = await fetch(TRANSFORM_URL, {
      cache: "no-cache",
      signal: controller.signal
    })
    if (!response.ok) return false

    const transform = (await response.json()) as { host?: string }
    const changed = transform.host ? setHostCurl(transform.host) : false

    if (changed) {
      // Requests already in flight went to the dead host and may hang
      // until the network timeout; reload once so everything re-resolves
      // against the new host instead of waiting for manual refresh.
      try {
        window.location.reload()
      } catch {
        // Non-browser environment (tests): the in-memory host above
        // has already been updated.
      }
    }
    return changed
  } catch {
    return false
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export const API_SK = process.env.API_SK
export const WARN = console.warn.bind(console)

export const NAME_GET_MEMORY = "get memory"

export const API_PROXY = "http://localhost:8787"

export const EMPTY_ARRAY = Object.freeze([])

/* eslint-disable no-undef */
/* eslint-disable functional/no-let */

import browser from "webextension-polyfill"

import { CAPTURE_PROFILE } from "../../generated/capture-profile"

// The capture flow only needs player scripts plus the playlist and
// seg-key endpoints. Block artwork, ad/analytics requests and media
// segments so the shared browser HTTP cache does not grow on every
// capture and the embedded JWPlayer cannot download video chunks.
// All patterns/domains come from the shared avs-core capture profile.
const blockConfig = CAPTURE_PROFILE.captureBlock
const CAPTURE_RULE_IDS = blockConfig.ruleIds

function compilePatterns(patterns: string[]): RegExp[] {
  return patterns.flatMap((pattern) => {
    try {
      return [new RegExp(pattern, "i")]
    } catch {
      return []
    }
  })
}

const MEDIA_SEGMENT_PATTERNS = compilePatterns(blockConfig.mediaUrlPatterns)
const IMAGE_URL_PATTERNS = compilePatterns(blockConfig.imageUrlPatterns)
const AD_DOMAINS = blockConfig.adDomains.map((domain) => domain.toLowerCase())
const BLOCKED_ASSET_HOSTS = blockConfig.blockedAssetHosts.map((domain) =>
  domain.toLowerCase()
)
const IMAGE_ACCEPT_PREFIXES = blockConfig.imageAcceptPrefixes.map((prefix) =>
  prefix.toLowerCase()
)
const IMAGE_DESTINATIONS = new Set(
  blockConfig.imageDestinations.map((dest) => dest.toLowerCase())
)

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`)
}

function isAdHost(host: string): boolean {
  return AD_DOMAINS.some((domain) => hostMatches(host, domain))
}

function isBlockedAssetHost(host: string): boolean {
  return BLOCKED_ASSET_HOSTS.some((domain) => hostMatches(host, domain))
}

function isMediaSegmentUrl(url: string): boolean {
  return MEDIA_SEGMENT_PATTERNS.some((pattern) => pattern.test(url))
}

function isImageUrl(url: string): boolean {
  return IMAGE_URL_PATTERNS.some((pattern) => pattern.test(url))
}

function parseHost(url: string): string {
  try {
    // eslint-disable-next-line n/no-unsupported-features/node-builtins
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ""
  }
}

function shouldBlockWebRequest(
  url: string,
  type: string,
  accept?: string
): boolean {
  const host = parseHost(url)
  const lowerType = type.toLowerCase()
  if (isAdHost(host)) return true
  if (isBlockedAssetHost(host)) return true
  if (lowerType === "image") return true
  if (
    accept &&
    IMAGE_ACCEPT_PREFIXES.some((prefix) =>
      accept.toLowerCase().startsWith(prefix)
    )
  )
    return true
  if (IMAGE_DESTINATIONS.has(lowerType)) return true
  if (
    lowerType === "media" ||
    lowerType === "ping" ||
    lowerType === "websocket"
  )
    return true
  if (isImageUrl(url)) return true
  if (
    (lowerType === "xmlhttprequest" || lowerType === "other") &&
    isMediaSegmentUrl(url)
  )
    return true
  return false
}

type WebRequestListener = (details: any) => unknown

const activeTabs = new Set<number>()
const webRequestListeners = new Map<number, WebRequestListener>()
let syncQueue: Promise<unknown> = Promise.resolve()

const RESOURCE_TYPE_NAMES: Record<string, string> = {
  image: "IMAGE",
  media: "MEDIA",
  xmlhttprequest: "XMLHTTPREQUEST",
  script: "SCRIPT",
  other: "OTHER",
  ping: "PING",
  websocket: "WEBSOCKET"
}

function buildRules(tabIds: number[]): chrome.declarativeNetRequest.Rule[] {
  const types = chrome.declarativeNetRequest?.ResourceType
  if (!types) return []
  const block = { type: chrome.declarativeNetRequest.RuleActionType.BLOCK }
  const rules: chrome.declarativeNetRequest.Rule[] = []
  blockConfig.blockRules.forEach((rule, index) => {
    const id = CAPTURE_RULE_IDS[index]
    if (id === undefined) return
    const mappedTypes = rule.resourceTypes.flatMap((name) => {
      const key = RESOURCE_TYPE_NAMES[name.toLowerCase()]
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const value = key
        ? (types as unknown as Record<string, any>)[key]
        : undefined
      return value === undefined ? [] : [value]
    })
    if (!mappedTypes.length) return
    const condition: chrome.declarativeNetRequest.RuleCondition = {
      resourceTypes: mappedTypes,
      tabIds
    }
    if (rule.regexFilter) condition.regexFilter = rule.regexFilter
    if (rule.requestDomains?.length)
      condition.requestDomains = rule.requestDomains
    rules.push({ id, priority: 3, action: block, condition })
  })
  return rules
}

function syncSessionRules(): Promise<unknown> {
  const run = async () => {
    const dnr = chrome.declarativeNetRequest
    if (typeof dnr?.updateSessionRules !== "function") return
    const tabIds = [...activeTabs]
    await dnr.updateSessionRules({
      removeRuleIds: CAPTURE_RULE_IDS,
      addRules: tabIds.length ? buildRules(tabIds) : []
    })
  }
  const next = syncQueue.then(run, run)
  syncQueue = next.catch(() => undefined)
  return next
}

function installWebRequestBlocker(tabId: number): boolean {
  if (webRequestListeners.has(tabId)) return true
  const webRequest = (
    browser as unknown as {
      webRequest?: {
        onBeforeRequest?: {
          addListener: (
            callback: (details: any) => any,
            filter: any,
            extraInfoSpec: string[]
          ) => void
          removeListener: (callback: (details: any) => any) => void
        }
      }
    }
  ).webRequest
  if (!webRequest?.onBeforeRequest) return false
  const listener = (details: any) => {
    if (details.tabId !== tabId) return undefined
    if (
      shouldBlockWebRequest(
        details.url,
        details.type,
        details.requestHeaders
          ?.find(
            (header: { name?: string }) =>
              String(header.name).toLowerCase() === "accept"
          )
          ?.value?.toString()
      )
    )
      return { cancel: true }
    return undefined
  }
  try {
    webRequest.onBeforeRequest.addListener(
      listener,
      {
        urls: ["<all_urls>"],
        tabId,
        types: [
          "image",
          "media",
          "xmlhttprequest",
          "script",
          "other",
          "ping",
          "websocket"
        ]
      },
      ["blocking"]
    )
    webRequestListeners.set(tabId, listener)
    return true
  } catch {
    return false
  }
}

function removeWebRequestBlocker(tabId: number): void {
  const listener = webRequestListeners.get(tabId)
  if (!listener) return
  webRequestListeners.delete(tabId)
  try {
    ;(
      browser as unknown as {
        webRequest?: {
          onBeforeRequest?: { removeListener: (callback: any) => void }
        }
      }
    ).webRequest?.onBeforeRequest?.removeListener(listener)
  } catch {
    // Listener already removed or API unavailable.
  }
}

export async function installCaptureBlockRules(tabId: number): Promise<void> {
  activeTabs.add(tabId)
  installWebRequestBlocker(tabId)
  try {
    await syncSessionRules()
  } catch {
    // Session rules unavailable: the MV2 webRequest blocker and the
    // in-page pause/hooks remain as defense in depth.
  }
}

export async function removeCaptureBlockRules(tabId: number): Promise<void> {
  activeTabs.delete(tabId)
  removeWebRequestBlocker(tabId)
  try {
    await syncSessionRules()
  } catch {
    // Ignore rule cleanup failures.
  }
}

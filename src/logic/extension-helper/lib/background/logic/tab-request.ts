/* eslint-disable no-undef */
/* eslint-disable functional/no-let, functional/no-loop-statements */

import {
  adblockBlockedError,
  classifyResponse,
  cloudflareChallengeError
} from "../../logic/detect-challenge"
import type { RequestOption, RequestResponse } from "../index"

// Mirrors the headless-WebView polling in ~/app CloudflareManager:
// wait for the page to load, then poll until the challenge markers are
// gone (managed challenges usually clear themselves within seconds).
const LOAD_TIMEOUT_MS = 30_000
const CHALLENGE_POLL_TIMEOUT_MS = 45_000
const CHALLENGE_POLL_INTERVAL_MS = 1_000
// Hard ceiling for the whole tab transport: without it, a request
// whose challenge never clears (or whose origin tab lands on an
// error page) leaves the page's bridge call pending forever and
// playback appears frozen with no error and no retry.
const TAB_REQUEST_TIMEOUT_MS = 20_000

type TabBodySpec =
  | { kind: "none" }
  | { kind: "text"; text: string }
  | { kind: "form"; entries: [string, string][] }

interface TabFetchSpec {
  url: string
  method: string
  headers: Record<string, string>
  body: TabBodySpec
  responseType: "arraybuffer" | "json" | "text"
}

// Runs in the target page's MAIN world via chrome.scripting.executeScript.
// It must stay self-contained: no imports or outer-scope references are
// available when the function source is serialized into the page.
async function fetchInPage(spec: TabFetchSpec): Promise<RequestResponse> {
  let body: FormData | string | undefined
  if (spec.body.kind === "form") {
    body = new FormData()
    for (const [key, value] of spec.body.entries) body.append(key, value)
  } else if (spec.body.kind === "text") {
    body = spec.body.text
  }

  const res = await fetch(spec.url, {
    method: spec.method,
    headers: spec.headers,
    body,
    credentials: "include"
  })

  const headers: Record<string, string> = {}
  res.headers.forEach((value, key) => {
    headers[key] = value
  })

  // The tab is a real rendered page, so its own scripts have already
  // run: harvest their proof-of-view proof and transformed token
  // (pv depends on real layout offsets and cannot be recomputed
  // faithfully from the raw HTML).
  const pageGlobals = window as unknown as Record<string, unknown>
  if (typeof pageGlobals._avsPv === "string")
    headers["x-avs-pv"] = pageGlobals._avsPv
  if (typeof pageGlobals._avsSk === "string")
    headers["x-avs-sk"] = pageGlobals._avsSk
  // The seg-key wrap key bound to this page load: the HTML fetched
  // via fetch() carries a freshly rotated _avsKw, so only the page
  // global matches the session the playlist was issued to.
  if (typeof pageGlobals._avsKw === "string")
    headers["x-avs-kw"] = pageGlobals._avsKw
  // The player's fingerprint probe: segment (chunks) requests must
  // carry it as X-Client-Env or the origin answers 403
  // "Missing segment token".
  const probe = pageGlobals._avsProbe as { envHash?: unknown } | undefined
  if (typeof probe?.envHash === "string")
    headers["x-client-env"] = probe.envHash

  let data: string
  if (spec.responseType === "arraybuffer") {
    const bytes = new Uint8Array(await res.arrayBuffer())
    let binary = ""
    const chunkSize = 0x8000
    for (let i = 0; i < bytes.length; i += chunkSize)
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
    data = btoa(binary)
  } else {
    data = await res.text()
  }

  return { status: res.status, url: res.url, headers, data }
}

// Same challenge check as the WebView polling in ~/app. Self-contained
// for the same executeScript reason as fetchInPage above.
function readChallengeInPage(): boolean {
  const text = document.body?.innerText ?? ""
  return (
    document.title.includes("Just a moment") ||
    text.includes("cf-challenge") ||
    text.includes("ray-id") ||
    document.querySelector(".captcha-placeholder") !== null ||
    // JS-gate shell: empty title + empty body while the challenge
    // script is still running (a served playlist/text page has
    // body text, so this does not false-positive on real content).
    (document.title === "" && text.trim() === "")
  )
}

const READ_CHALLENGE_CODE = `(${readChallengeInPage.toString()})()`

// Mirrors ADBLOCK_WARNING_MARKERS in ../../logic/detect-challenge.
// Self-contained for the same executeScript reason as above.
function readAdblockWarningInPage(): boolean {
  const text = (document.body?.innerText ?? "").toLowerCase()
  return (
    text.includes("adblock") ||
    text.includes("ad-block") ||
    text.includes("ad blocker") ||
    text.includes("chặn quảng cáo") ||
    text.includes("trình chặn quảng cáo") ||
    text.includes("please whitelist") ||
    text.includes("disable your blocker")
  )
}

const READ_ADBLOCK_CODE = `(${readAdblockWarningInPage.toString()})()`

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function execInMainWorld<T>(
  tabId: number,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  func: (...args: any[]) => unknown,
  args: unknown[] = [],
  frameId?: number,
  timeoutMs = 10_000
): Promise<T | undefined> {
  if (
    typeof chrome === "undefined" ||
    typeof chrome.scripting?.executeScript !== "function"
  )
    return undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const execTimeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), timeoutMs)
    })
    const results = await Promise.race([
      chrome.scripting.executeScript({
        target: { tabId, frameIds: [frameId ?? 0] },
        world: "MAIN",
        func,
        args
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any),
      execTimeout
    ])
    return results?.[0]?.result as T | undefined
  } catch {
    // Frame is showing a browser error page (transient origin 5xx
    // during navigation) or has no usable frame: report "no result"
    // instead of leaking Chrome's "Frame with ID 0 is showing error
    // page" to callers.
    return undefined
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function isStillChallenging(tabId: number, frameId?: number): Promise<boolean> {
  const main = await execInMainWorld<boolean>(tabId, readChallengeInPage, [], frameId)
  if (main !== undefined) return main

  // MV2 fallback: tabs.executeScript has no MAIN world, but reading the
  // DOM from an isolated world is enough for the challenge check.
  try {
    const [value] = await chrome.tabs.executeScript(tabId, {
      code: READ_CHALLENGE_CODE
    })
    return value ?? false
  } catch {
    return false
  }
}

async function hasAdblockWarning(tabId: number, frameId?: number): Promise<boolean> {
  const main = await execInMainWorld<boolean>(tabId, readAdblockWarningInPage, [], frameId)
  if (main !== undefined) return main

  try {
    const [value] = await chrome.tabs.executeScript(tabId, {
      code: READ_ADBLOCK_CODE
    })
    return value ?? false
  } catch {
    return false
  }
}

async function waitForChallengeCleared(
  tabId: number,
  frameId: number | undefined,
  timeoutMs = CHALLENGE_POLL_TIMEOUT_MS
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  let activated = false
  const poll = async (): Promise<boolean> => {
    if (!(await isStillChallenging(tabId, frameId))) return true
    // Background tabs throttle the challenge script's timers and
    // network proof; activating the tab lets it pass on its own.
    if (!activated) {
      activated = true
      await chrome.tabs.update(tabId, { active: true }).catch(() => undefined)
    }
    if (Date.now() >= deadline) return false
    await delay(CHALLENGE_POLL_INTERVAL_MS)
    return poll()
  }
  return poll()
}

function waitForTabComplete(
  tabId: number,
  timeoutMs = LOAD_TIMEOUT_MS
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (value: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      chrome.tabs.onUpdated.removeListener(onUpdated)
      chrome.tabs.onRemoved.removeListener(onRemoved)
      resolve(value)
    }
    const onUpdated = (id: number, info: chrome.tabs.TabChangeInfo) => {
      if (id === tabId && info.status === "complete") finish(true)
    }
    const onRemoved = (id: number) => {
      if (id === tabId) finish(false)
    }
    const timer = setTimeout(() => finish(false), timeoutMs)
    chrome.tabs.onUpdated.addListener(onUpdated)
    chrome.tabs.onRemoved.addListener(onRemoved)
    // The tab may already be complete before the listeners attach.
    // eslint-disable-next-line no-void
    void (async () => {
      try {
        const tab = await chrome.tabs.get(tabId)
        if (tab.status === "complete") finish(true)
      } catch {
        finish(false)
      }
    })()
  })
}

interface OriginTabSession {
  tabId: number
  refs: number
  ready: Promise<boolean>
  idleTimer?: ReturnType<typeof setTimeout>
  /** URL the tab is currently anchored at (usually the player page). */
  url: string
  /**
   * Frame id of the embedded player iframe, once it has loaded.
   * The provider serves the player only inside a frame, so the
   * anchor tab itself stays on a host page the extension can
   * inject into and the player is embedded in a child frame;
   * fetch/harvest run in that frame.
   */
  frameId?: number
  /**
   * Resolve with the embedded frame id once the frame has loaded
   * (or a short timeout elapses). Callers must await this instead
   * of reading a frameId captured when the session was acquired:
   * embedding finishes asynchronously after acquisition returns.
   */
  frameReady?: Promise<number | undefined>
}

// Keep the origin tab (anchored at the first URL requested for the
// origin, usually the player page) alive briefly after release so
// follow-up requests (playlist, segments) run in the same page
// context. Closing it immediately forced later requests onto fresh
// tabs navigated straight to the target URL, whose missing player
// context makes the server answer with a different payload variant.
// After a successful tab harvest the anchor tab has done its job:
// close it promptly instead of letting it linger. Note Chrome
// clamps alarm delays to a ~30s minimum, so this is effectively
// ~30s (the setTimeout fallback only applies while the worker
// happens to stay alive). Tabs kept open for manual challenge /
// adblock handling are excluded.
const SESSION_CLOSE_AFTER_USE_MS = 3_000

const originTabs = new Map<string, OriginTabSession>()

// The service worker can be terminated while anchor tabs are open,
// losing the in-memory session map (and its idle-close timers) and
// orphaning those tabs forever — every later play after a worker
// restart would leave another tab behind. Track anchor tab ids in
// session storage and close leftovers from a previous instance on
// startup.
const ANCHOR_IDS_KEY = "avsAnchorTabIds"

function anchorStorageArea(): typeof chrome.storage.session | undefined {
  return chrome.storage?.session ?? chrome.storage.local
}

async function loadAnchorIds(): Promise<number[]> {
  try {
    const area = anchorStorageArea()
    if (!area) return []
    const result = await area.get(ANCHOR_IDS_KEY)
    const value = result[ANCHOR_IDS_KEY]
    return Array.isArray(value)
      ? value.filter((id) => typeof id === "number")
      : []
  } catch {
    return []
  }
}

async function saveAnchorIds(ids: number[]): Promise<void> {
  try {
    await anchorStorageArea()?.set({ [ANCHOR_IDS_KEY]: ids })
  } catch {
    // Storage unavailable; cleanup is best-effort.
  }
}

async function trackAnchorTab(tabId: number): Promise<void> {
  const ids = await loadAnchorIds()
  if (!ids.includes(tabId)) {
    ids.push(tabId)
    await saveAnchorIds(ids)
  }
}

async function untrackAnchorTab(tabId: number): Promise<void> {
  const ids = await loadAnchorIds()
  await saveAnchorIds(ids.filter((id) => id !== tabId))
}

// eslint-disable-next-line no-void
void (async () => {
  const orphanIds = await loadAnchorIds()
  if (!orphanIds.length) return
  await saveAnchorIds([])
  for (const tabId of orphanIds) {
    try {
      await chrome.tabs.remove(tabId)
    } catch {
      // Already closed.
    }
  }
})()

// Durable close timer: setTimeout dies with the service worker,
// so successful harvests scheduled their close via alarms instead.
// The alarm is (re)created on release and cleared when the tab is
// re-acquired; firing removes the anchor tab even if the worker
// was terminated in between.
const CLOSE_ANCHOR_ALARM = "avsCloseAnchorTab"

function scheduleAnchorClose(tabId: number): void {
  try {
    // AlarmCreateInfo has no tabId field; carry it in the name
    // suffix so the handler can recover it after a worker restart.
    chrome.alarms?.create(`${CLOSE_ANCHOR_ALARM}:${tabId}`, {
      delayInMinutes: SESSION_CLOSE_AFTER_USE_MS / 60000
    })
  } catch {
    // alarms unavailable (older MV2 builds): setTimeout path covers it
  }
}

function cancelAnchorClose(tabId?: number): void {
  try {
    // eslint-disable-next-line no-void
    void chrome.alarms?.clear(CLOSE_ANCHOR_ALARM)
    if (tabId !== undefined) {
      // eslint-disable-next-line no-void
      void chrome.alarms?.clear(`${CLOSE_ANCHOR_ALARM}:${tabId}`)
    }
  } catch {
    // ignore
  }
}

try {
  chrome.alarms?.onAlarm.addListener(async (alarm) => {
    if (!alarm.name.startsWith(`${CLOSE_ANCHOR_ALARM}:`)) return
    const tabId = Number(alarm.name.slice(CLOSE_ANCHOR_ALARM.length + 1))
    if (!Number.isFinite(tabId)) return
    const ids = await loadAnchorIds()
    if (!ids.includes(tabId)) return
    await saveAnchorIds(ids.filter((id) => id !== tabId))
    if (originTabs.get("https://storage.googleapiscdn.com")?.tabId === tabId)
      originTabs.delete("https://storage.googleapiscdn.com")
    try {
      await chrome.tabs.remove(tabId)
    } catch {
      // Already closed.
    }
  })
} catch {
  // alarms unavailable: orphan cleanup on startup still applies
}

// Embed the provider player in an iframe hosted on a page the
// extension can inject into. A top-level navigation to /player/*
// is rejected by the origin ("Video chỉ phát trong iframe" /
// frame-only player), and a cross-origin fetch from the app page
// has no player globals to harvest. This runs in the MAIN world of
// the anchor tab and polls until the frame reports loaded (or a
// short timeout).
interface EmbedResult {
  frameId?: number
  loaded: boolean
}

// Resolve the numeric frameId of the embedded player frame by
// asking every frame in the tab for its URL. webNavigation is not
// available to this worker build, so probe via scripting instead.
// The main frame of the anchor tab is example.com; the player
// subframe's URL may gain a trailing slash or query during load,
// so matching is by origin + pathname rather than exact href.
// Retries briefly because the subframe entry appears once the
// iframe starts loading its document.
async function resolvePlayerFrameId(
  tabId: number,
  frameUrl: string,
  timeoutMs = 10_000
): Promise<number | undefined> {
  // eslint-disable-next-line n/no-unsupported-features/node-builtins
  const wanted = new URL(frameUrl)
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        world: "MAIN",
        func: () => location.href
      })
      const match = results?.find((r) => {
        if (r.frameId === 0 || typeof r.result !== "string") return false
        try {
          // eslint-disable-next-line n/no-unsupported-features/node-builtins
          const u = new URL(r.result)
          return u.origin === wanted.origin && u.pathname === wanted.pathname
        } catch {
          return false
        }
      })
      if (match) return match.frameId
    } catch {
      // fall through to retry until the deadline
    }
    if (Date.now() >= deadline) return undefined
    await delay(250)
  }
}

async function embedPlayerFrame(
  tabId: number,
  frameUrl: string
): Promise<EmbedResult> {
  const embedFn = (url: string): Promise<EmbedResult> => {
    const existing = document.getElementById(
      "avs-player-frame"
    ) as HTMLIFrameElement | null
    if (existing && existing.dataset.avsUrl === url) {
      return Promise.resolve({
        frameId: undefined,
        loaded: existing.dataset.avsLoaded === "1"
      })
    }
    existing?.remove()
    const frame = document.createElement("iframe")
    frame.id = "avs-player-frame"
    frame.dataset.avsUrl = url
    frame.src = url
    frame.style.cssText =
      "position:fixed;left:0;top:0;width:1280px;height:720px;border:0;visibility:visible"
    frame.setAttribute("allow", "autoplay; fullscreen")
    ;(document.body || document.documentElement).appendChild(frame)
    return new Promise<EmbedResult>((resolve) => {
      const deadline = Date.now() + 15_000
      const poll = (): void => {
        if (frame.dataset.avsLoaded === "1") {
          resolve({ loaded: true })
          return
        }
        if (Date.now() >= deadline)
          resolve({ loaded: false })
        setTimeout(poll, 250)
      }
      frame.addEventListener("load", () => {
        frame.dataset.avsLoaded = "1"
      })
      if (frame.contentWindow) {
        try {
          if ((frame.contentDocument?.readyState || "") === "complete")
            frame.dataset.avsLoaded = "1"
        } catch {
          // cross-origin access throws; the load event is authoritative
        }
      }
      poll()
    })
  }
  // The embed probe polls for up to 15s inside the page, so the
  // generic 10s executeScript ceiling would cut it off mid-load.
  const result = await execInMainWorld<EmbedResult>(
    tabId,
    embedFn,
    [frameUrl],
    0,
    20_000
  )
  const loaded = result?.loaded ?? false
  if (!loaded) return { loaded: false }
  const frameId = await resolvePlayerFrameId(tabId, frameUrl)
  return { loaded: true, frameId }
}

// Start embedding the player frame once the anchor tab itself has
// finished loading. Injecting before that races the initial
// about:blank/navigation document: the embed script lands in a
// document that is about to be replaced, so the iframe is lost and
// the harvest silently runs in the host page. The returned promise
// resolves with the frame id (or undefined when embedding failed)
// and is also stored on the session for later requests.
function startPlayerFrameEmbed(
  session: OriginTabSession,
  frameUrl: string
): Promise<number | undefined> {
  const promise = (async (): Promise<number | undefined> => {
    const ready = await session.ready.catch(() => false)
    if (!ready) return undefined
    const result = await embedPlayerFrame(session.tabId, frameUrl).catch(
      () => ({ loaded: false }) as EmbedResult
    )
    session.frameId = result.loaded ? result.frameId : undefined
    return session.frameId
  })()
  session.frameReady = promise
  return promise
}

async function acquireOriginTab(
  origin: string,
  tabUrl: string
): Promise<{
  tabId: number
  ready: Promise<boolean>
  url: string
  frameId?: number
  frameReady?: Promise<number | undefined>
  release: (keepFocused: boolean) => Promise<void>
}> {
  // Hard ceiling on tab creation/reload: chrome.tabs.create/update
  // have no timeout of their own and a wedged call would otherwise
  // leave session.ready (and every caller awaiting it) pending
  // forever.
  let acquireTimer: ReturnType<typeof setTimeout> | undefined
  const acquireTimeout = new Promise<never>((_resolve, reject) => {
    acquireTimer = setTimeout(() => {
      reject(
        new Error(`Acquiring origin tab timed out after ${LOAD_TIMEOUT_MS}ms: ${tabUrl}`)
      )
    }, LOAD_TIMEOUT_MS)
  })
  try {
    return await Promise.race([
      acquireOriginTabInner(origin, tabUrl),
      acquireTimeout
    ])
  } finally {
    if (acquireTimer) clearTimeout(acquireTimer)
  }
}

async function acquireOriginTabInner(
  origin: string,
  tabUrl: string
): Promise<{
  tabId: number
  ready: Promise<boolean>
  url: string
  frameId?: number
  frameReady?: Promise<number | undefined>
  release: (keepFocused: boolean) => Promise<void>
}> {
  // eslint-disable-next-line n/no-unsupported-features/node-builtins
  const isPlayer = new URL(tabUrl).pathname.startsWith("/player/")
  // The provider origin root is not a usable host page: it serves a
  // bare "Cannot GET /" error with no content script, so script
  // execution there can never embed the player. Anchor the tab on
  // example.com instead — a stable page the extension can inject
  // into — and embed the player in an iframe from there.
  const anchorUrl = isPlayer ? "https://example.com/" : tabUrl
  let session = originTabs.get(origin)
  if (!session) {
    const tab = await chrome.tabs.create({ url: anchorUrl, active: false })
    if (tab.id === undefined) throw new Error("Failed to create tab")
    session = {
      tabId: tab.id,
      refs: 0,
      ready: waitForTabComplete(tab.id),
      url: tabUrl
    }
    originTabs.set(origin, session)
    // eslint-disable-next-line no-void
    void trackAnchorTab(tab.id)
    if (isPlayer) startPlayerFrameEmbed(session, tabUrl)
  } else if (
    // A fresh player page must be re-embedded so the harvested
    // pv/token globals belong to this session; playlist and
    // segment requests instead reuse the existing frame context.
    session.url !== tabUrl &&
    isPlayer
  ) {
    if (session.url !== anchorUrl) {
      await chrome.tabs
        .update(session.tabId, { url: anchorUrl })
        .catch(() => undefined)
      session.ready = waitForTabComplete(session.tabId)
    }
    session.url = tabUrl
    startPlayerFrameEmbed(session, tabUrl)
  }
  if (session.idleTimer) {
    clearTimeout(session.idleTimer)
    session.idleTimer = undefined
  }
  cancelAnchorClose(session.tabId)
  session.refs += 1
  const current = session
  return {
    tabId: current.tabId,
    ready: current.ready,
    // Live accessors, not snapshots: embedding finishes after
    // acquisition returns, and a retry may replace the frame.
    get url() {
      return current.url
    },
    get frameId() {
      return current.frameId
    },
    set frameId(value: number | undefined) {
      current.frameId = value
    },
    get frameReady() {
      return current.frameReady
    },
    set frameReady(value: Promise<number | undefined> | undefined) {
      current.frameReady = value
    },
    release: async (keepFocused: boolean) => {
      current.refs -= 1
      if (keepFocused) return
      if (current.refs > 0) return
      // Successful harvest: close promptly (3s grace for
      // back-to-back requests on the same origin) instead of
      // keeping the anchor tab around for the full idle window.
      // keepFocused tabs stay open for manual challenge solving.
      scheduleAnchorClose(current.tabId)
      current.idleTimer = setTimeout(() => {
        if (originTabs.get(origin) === current) originTabs.delete(origin)
        // eslint-disable-next-line no-void
        void untrackAnchorTab(current.tabId)
        // eslint-disable-next-line no-void
        void chrome.tabs.remove(current.tabId).catch(() => undefined)
      }, SESSION_CLOSE_AFTER_USE_MS)
    }
  }
}

export async function focusTab(tabId: number): Promise<void> {
  const tab = await chrome.tabs.get(tabId).catch(() => undefined)
  await chrome.tabs.update(tabId, { active: true }).catch(() => undefined)
  if (tab?.windowId !== undefined) {
    await chrome.windows
      .update(tab.windowId, { focused: true })
      .catch(() => undefined)
  }
}

/** Open the target page in a new focused tab for manual challenge solving. */
export async function openFocusedTab(url: string): Promise<void> {
  const tab = await chrome.tabs.create({ url, active: true })
  if (tab.id !== undefined) await focusTab(tab.id)
}

async function executeRequestInTab(
  tabId: number,
  req: RequestOption,
  frameId?: number
): Promise<RequestResponse | undefined> {
  const spec: TabFetchSpec = {
    url: req.url,
    method: req.method ?? "GET",
    headers: req.headers ?? {},
    responseType: req.responseType ?? "text",
    body:
      req.data === undefined
        ? { kind: "none" }
        : typeof req.data === "string"
          ? { kind: "text", text: req.data }
          : {
              kind: "form",
              entries: Object.entries(req.data).map(
                ([key, value]) => [key, String(value)] as [string, string]
              )
            }
  }
  return execInMainWorld<RequestResponse>(tabId, fetchInPage, [spec], frameId)
}

/**
 * Send the request from inside a background tab on the target origin:
 * open (or reuse) a background tab, wait for it to load and for any
 * interstitial challenge to clear, then fetch from the page's MAIN
 * world. Falls back to a plain background fetch after the tab has
 * loaded when MAIN-world execution is unavailable (MV2), so a freshly
 * cleared cookie still helps. If the result is still challenged, the
 * tab is focused for the user and the request is failed.
 */
export async function runRequestInTab(
  req: RequestOption,
  fallbackFetch: () => Promise<RequestResponse>
): Promise<RequestResponse> {
  const work = runRequestInTabInner(req, fallbackFetch)
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(
        new Error(
          `Tab request timed out after ${TAB_REQUEST_TIMEOUT_MS}ms: ${req.url}`
        )
      )
    }, TAB_REQUEST_TIMEOUT_MS)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function runRequestInTabInner(
  req: RequestOption,
  fallbackFetch: () => Promise<RequestResponse>
): Promise<RequestResponse> {
  // eslint-disable-next-line n/no-unsupported-features/node-builtins
  const origin = new URL(req.url).origin
  const method = (req.method ?? "GET").toUpperCase()
  // Navigating a non-GET endpoint directly can trigger downloads or
  // error pages; the origin root is enough to establish the context.
  const tabUrl = method === "GET" ? req.url : `${origin}/`

  const session = await acquireOriginTab(origin, tabUrl)
  let keepFocused = false
  try {
    await session.ready
    // Await the embed promise itself: a frameId read at acquire
    // time is taken before embedding finishes and would still be
    // undefined here, silently running the fetch in the host page
    // (which has no player globals to harvest).
    let frameId = session.frameId
    if (session.frameReady)
      frameId = await session.frameReady.catch(() => undefined)

    if (!(await waitForChallengeCleared(session.tabId, frameId))) {
      keepFocused = true
      await focusTab(session.tabId)
      throw cloudflareChallengeError(req.url)
    }

    // The provider player page overlays an anti-adblock warning and
    // never initializes its pv/token globals when an adblocker
    // blocks its ad script. Surface that directly instead of
    // letting the fetch fail downstream as a bare 403.
    if (await hasAdblockWarning(session.tabId, frameId)) {
      keepFocused = true
      await focusTab(session.tabId)
      throw adblockBlockedError(
        req.url,
        `ERR_ADBLOCK_BLOCKED: ${origin} shows an adblock warning in the player tab; whitelist ${origin} in the adblocker and retry: ${req.url}`
      )
    }

    let viaTab = await executeRequestInTab(session.tabId, req, frameId).catch(
      () => undefined
    )
    if (!viaTab) {
      // The tab may have landed on a browser error page (transient
      // origin 5xx): reload it once and retry before falling back
      // to the plain background fetch. For an iframe-embedded
      // player the reload must go back to the host anchor page and
      // re-embed the player; navigating the tab itself to a
      // /player/* URL is rejected by the provider (frame-only
      // playback) and would destroy the harvested context.
      // eslint-disable-next-line n/no-unsupported-features/node-builtins
      const isPlayerRequest = new URL(req.url).pathname.startsWith(
        "/player/"
      )
      const hasEmbeddedPlayer = Boolean(session.frameId ?? session.frameReady)
      const retryAsIframe = hasEmbeddedPlayer || isPlayerRequest
      const playerUrlToEmbed = isPlayerRequest ? req.url : session.url
      const retryUrl = retryAsIframe ? "https://example.com/" : tabUrl
      await chrome.tabs
        .update(session.tabId, { url: retryUrl })
        .catch(() => undefined)
      await waitForTabComplete(session.tabId).catch(() => false)
      if (retryAsIframe) {
        const embedded = await embedPlayerFrame(
          session.tabId,
          playerUrlToEmbed
        ).catch(() => ({ loaded: false }) as EmbedResult)
        frameId = embedded.loaded ? embedded.frameId : undefined
        session.frameId = frameId
        session.frameReady = Promise.resolve(frameId)
      }
      viaTab = await executeRequestInTab(session.tabId, req, frameId).catch(
        () => undefined
      )
    }
    const res = viaTab ?? (await fallbackFetch())

    const classification = classifyResponse({
      status: res.status,
      headers: res.headers,
      bodyText: typeof res.data === "string" ? res.data : undefined
    })
    if (classification !== "ok") {
      keepFocused = true
      await focusTab(session.tabId)
      if (await hasAdblockWarning(session.tabId, frameId)) {
        throw adblockBlockedError(
          req.url,
          `ERR_ADBLOCK_BLOCKED: ${origin} shows an adblock warning in the player tab; whitelist ${origin} in the adblocker and retry: ${req.url}`
        )
      }
      throw cloudflareChallengeError(
        req.url,
        classification === "cloudflare"
          ? `Cloudflare challenge requires manual verification: ${req.url}`
          : `Request still blocked after retrying in tab: ${req.url}`
      )
    }

    return res
  } finally {
    await session.release(keepFocused)
  }
}

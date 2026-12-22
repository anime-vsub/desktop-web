/* eslint-disable no-undef */
/* eslint-disable functional/no-let, functional/no-loop-statements */

import { CAPTURE_AGENT_SCRIPT } from "../../generated/capture-agent"
import { CAPTURE_PROFILE } from "../../generated/capture-profile"
import {
  adblockBlockedError,
  classifyResponse,
  cloudflareChallengeError
} from "../../logic/detect-challenge"
import type {
  PlayerCapturePlaylist,
  PlayerCaptureRequest,
  PlayerCaptureResult,
  PlayerCaptureSegKeyResult,
  RequestOption,
  RequestResponse
} from "../index"

import {
  installCaptureBlockRules,
  removeCaptureBlockRules
} from "./capture-rules"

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
// Live player-session capture: wait for the rendered player to expose
// `_avsKw` and its playlist URL, fetch that playlist in-frame, then
// keep the same iframe alive briefly so the caller's seg-key requests
// reuse the exact rendered session (same rotated kw / cookies).
const CAPTURE_PLAYLIST_TIMEOUT_MS = 30_000
const CAPTURE_POLL_INTERVAL_MS = 250
const CAPTURE_ACCESS_TIMEOUT_MS = 15_000

interface PlaylistPageResult {
  pending?: boolean
  inFlight?: boolean
  error?: string
  status?: number
  body?: string
  diag?: unknown
  playlist?: PlayerCapturePlaylist
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const CAPTURE_AGENT_FILE = "assets/capture-agent.js"

// Runs in the target frame's MAIN world. Must stay self-contained: no
// imports or outer-scope references are available when serialized.
function dispatchPageAgent(
  action: string,
  spec: Record<string, unknown>
): unknown {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as unknown as Record<string, any>
  const agent =
    w.__avsPageAgent ||
    (typeof w.__avsCreatePageAgent === "function"
      ? w.__avsCreatePageAgent(w)
      : undefined)
  if (!agent || typeof agent[action] !== "function") return undefined
  return agent[action](spec)
}

// Inject the shared avs-core page agent (static asset synced from
// avs-core) into the target frame's MAIN world, then invoke one action
// with a spec carrying the shared capture profile.
async function executeAgentAction<T>(
  tabId: number,
  action: string,
  spec: Record<string, unknown>,
  frameId?: number,
  timeoutMs = 10_000
): Promise<T | undefined> {
  if (
    typeof chrome !== "undefined" &&
    typeof chrome.scripting?.executeScript === "function"
  ) {
    const result = await execInMainWorld<T>(
      tabId,
      dispatchPageAgent,
      [action, spec],
      frameId,
      timeoutMs
    )
    if (result !== undefined) return result
    try {
      await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frameId ?? 0] },
        world: "MAIN",
        files: [CAPTURE_AGENT_FILE]
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
    } catch {
      return undefined
    }
    return execInMainWorld<T>(
      tabId,
      dispatchPageAgent,
      [action, spec],
      frameId,
      timeoutMs
    )
  }
  if (
    typeof chrome !== "undefined" &&
    typeof chrome.tabs?.executeScript === "function"
  ) {
    try {
      const options: { frameId?: number } = {}
      if (frameId !== undefined) options.frameId = frameId
      await chrome.tabs.executeScript(tabId, {
        code: CAPTURE_AGENT_SCRIPT,
        ...options
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      const code = `(function(){var a=window.__avsPageAgent;if(!a||typeof a[${JSON.stringify(
        action
      )}]!=="function")return;return a[${JSON.stringify(
        action
      )}](${JSON.stringify(spec)});})()`
      const results = await chrome.tabs.executeScript(tabId, {
        code,
        ...options
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      return results?.[0] as T | undefined
    } catch {
      return undefined
    }
  }
  return undefined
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
    // Chrome serializes an undefined page result as null; normalize
    // both to undefined so callers know the action did not run.
    return (results?.[0]?.result as T | null | undefined) ?? undefined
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

async function readPageMarkers(
  tabId: number,
  frameId?: number
): Promise<{ challenge: boolean; adblock: boolean }> {
  const result = await executeAgentAction<{
    challenge?: boolean
    adblock?: boolean
  }>(tabId, "probeMarkers", { profile: CAPTURE_PROFILE }, frameId, 5_000)
  return {
    challenge: Boolean(result?.challenge),
    adblock: Boolean(result?.adblock)
  }
}

async function isStillChallenging(
  tabId: number,
  frameId?: number
): Promise<boolean> {
  return (await readPageMarkers(tabId, frameId)).challenge
}

async function hasAdblockWarning(
  tabId: number,
  frameId?: number
): Promise<boolean> {
  return (await readPageMarkers(tabId, frameId)).adblock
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
  /** App tab that requested this capture; closing it tears down the anchor. */
  ownerTabId?: number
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

// Active capture sessions are persisted in session storage so a
// service worker restart can find and close any orphaned anchor tab
// instead of leaking it. Completed captures close their tab; the next
// episode creates a fresh one.
interface StoredAnchorSession {
  origin: string
  tabId: number
  url: string
  ownerTabId?: number
}

const ANCHOR_SESSIONS_KEY = "avsAnchorSessions"
const LEGACY_ANCHOR_IDS_KEY = "avsAnchorTabIds"

function anchorStorageArea(): typeof chrome.storage.session | undefined {
  return chrome.storage?.session ?? chrome.storage.local
}

async function loadStoredAnchorSessions(): Promise<StoredAnchorSession[]> {
  try {
    const area = anchorStorageArea()
    if (!area) return []
    const result = await area.get(ANCHOR_SESSIONS_KEY)
    const value = result[ANCHOR_SESSIONS_KEY]
    if (!Array.isArray(value)) return []
    return value.filter(
      (item): item is StoredAnchorSession =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as StoredAnchorSession).origin === "string" &&
        typeof (item as StoredAnchorSession).tabId === "number" &&
        typeof (item as StoredAnchorSession).url === "string"
    )
  } catch {
    return []
  }
}

let anchorPersistQueue: Promise<unknown> = Promise.resolve()

async function persistAnchorSessions(): Promise<void> {
  const run = async (): Promise<void> => {
    try {
      const area = anchorStorageArea()
      if (!area) return
      const sessions: StoredAnchorSession[] = []
      for (const [origin, session] of originTabs) {
        sessions.push({
          origin,
          tabId: session.tabId,
          url: session.url,
          ...(session.ownerTabId !== undefined
            ? { ownerTabId: session.ownerTabId }
            : {})
        })
      }
      await area.set({ [ANCHOR_SESSIONS_KEY]: sessions })
    } catch {
      // Storage unavailable; cleanup is best-effort.
    }
  }
  const next = anchorPersistQueue.then(run, run)
  anchorPersistQueue = next.catch(() => undefined)
  return next
}

async function loadLegacyAnchorIds(): Promise<number[]> {
  try {
    const area = anchorStorageArea()
    if (!area) return []
    const result = await area.get(LEGACY_ANCHOR_IDS_KEY)
    const value = result[LEGACY_ANCHOR_IDS_KEY]
    return Array.isArray(value)
      ? value.filter((id) => typeof id === "number")
      : []
  } catch {
    return []
  }
}

async function clearLegacyAnchorIds(): Promise<void> {
  try {
    await anchorStorageArea()?.set({ [LEGACY_ANCHOR_IDS_KEY]: [] })
  } catch {
    // Storage unavailable; cleanup is best-effort.
  }
}

const anchorStateReady = (async (): Promise<void> => {
  const stored = await loadStoredAnchorSessions()
  const keepTabs = new Set<number>()
  for (const item of stored) {
    const ownerAlive =
      item.ownerTabId === undefined
        ? true
        : await chrome.tabs
          .get(item.ownerTabId)
          .then(() => true)
          .catch(() => false)
    const tabAlive =
      ownerAlive &&
      (await chrome.tabs
        .get(item.tabId)
        .then(() => true)
        .catch(() => false))
    if (tabAlive) {
      originTabs.set(item.origin, {
        tabId: item.tabId,
        refs: 0,
        ready: waitForTabComplete(item.tabId),
        url: item.url,
        ...(item.ownerTabId !== undefined
          ? { ownerTabId: item.ownerTabId }
          : {})
      })
      keepTabs.add(item.tabId)
      await installCaptureBlockRules(item.tabId).catch(() => undefined)
      continue
    }
    await removeCaptureBlockRules(item.tabId).catch(() => undefined)
    try {
      await chrome.tabs.remove(item.tabId)
    } catch {
      // Already closed.
    }
  }
  const legacyIds = await loadLegacyAnchorIds()
  if (legacyIds.length) {
    await clearLegacyAnchorIds()
    for (const tabId of legacyIds) {
      if (keepTabs.has(tabId)) continue
      await removeCaptureBlockRules(tabId).catch(() => undefined)
      try {
        await chrome.tabs.remove(tabId)
      } catch {
        // Already closed.
      }
    }
  }
  await persistAnchorSessions()
})()

// Durable close timer: setTimeout dies with the service worker,
// so successful harvests scheduled their close via alarms instead.
// The alarm is (re)created on release and cleared when the tab is
// re-acquired; firing removes the anchor tab even if the worker
// was terminated in between.
const CLOSE_ANCHOR_ALARM = "avsCloseAnchorTab"

function scheduleAnchorClose(
  tabId: number,
  delayMs = SESSION_CLOSE_AFTER_USE_MS
): void {
  try {
    // AlarmCreateInfo has no tabId field; carry it in the name
    // suffix so the handler can recover it after a worker restart.
    chrome.alarms?.create(`${CLOSE_ANCHOR_ALARM}:${tabId}`, {
      delayInMinutes: Math.max(0.05, delayMs / 60000)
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
    for (const [originKey, active] of [...originTabs])
      if (active.tabId === tabId) originTabs.delete(originKey)
    await persistAnchorSessions()
    await removeCaptureBlockRules(tabId).catch(() => undefined)
    try {
      await chrome.tabs.remove(tabId)
    } catch {
      // Already closed.
    }
  })
} catch {
  // alarms unavailable: orphan cleanup on startup still applies
}

try {
  chrome.tabs.onRemoved?.addListener((tabId) => {
    let changed = false
    for (const [originKey, active] of [...originTabs]) {
      if (active.tabId === tabId) {
        originTabs.delete(originKey)
        changed = true
        // eslint-disable-next-line no-void
        void removeCaptureBlockRules(tabId)
        continue
      }
      if (active.ownerTabId === tabId) {
        originTabs.delete(originKey)
        changed = true
        if (active.idleTimer) clearTimeout(active.idleTimer)
        cancelAnchorClose(active.tabId)
        // eslint-disable-next-line no-void
        void removeCaptureBlockRules(active.tabId)
        // eslint-disable-next-line no-void
        void chrome.tabs.remove(active.tabId).catch(() => undefined)
      }
    }
    if (changed) {
      // eslint-disable-next-line no-void
      void persistAnchorSessions()
    }
  })
} catch {
  // tabs API unavailable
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
  frameUrl: string,
  force = false
): Promise<EmbedResult> {
  const embedFn = (url: string, forceReload: boolean): Promise<EmbedResult> => {
    const existing = document.getElementById(
      "avs-player-frame"
    ) as HTMLIFrameElement | null
    if (!forceReload && existing && existing.dataset.avsUrl === url) {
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
        if (Date.now() >= deadline) resolve({ loaded: false })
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
    [frameUrl, force],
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
  frameUrl: string,
  force = false
): Promise<number | undefined> {
  const promise = (async (): Promise<number | undefined> => {
    const ready = await session.ready.catch(() => false)
    if (!ready) return undefined
    const result = await embedPlayerFrame(session.tabId, frameUrl, force).catch(
      () => ({ loaded: false }) as EmbedResult
    )
    session.frameId = result.loaded ? result.frameId : undefined
    return session.frameId
  })()
  session.frameReady = promise
  return promise
}

interface ReleaseOptions {
  /** Delay before closing the anchor tab after release (default 3s). */
  keepOpenMs?: number
  /** Close the anchor tab immediately when the last ref releases. */
  closeNow?: boolean
}

// eslint-disable-next-line functional/no-mixed-types
interface OriginTabHandle {
  tabId: number
  ready: Promise<boolean>
  url: string
  frameId?: number
  frameReady?: Promise<number | undefined>
  release: (keepFocused: boolean, options?: ReleaseOptions) => Promise<void>
}

interface AcquireOriginOptions {
  blockCaptureResources?: boolean
  /** Re-embed the player iframe even when the player URL is unchanged. */
  forceEmbedPlayer?: boolean
  /** Only reuse an already-live tab; fail if none is active for the origin. */
  reuseExisting?: boolean
  /** App tab that owns the capture session; closing it closes the anchor. */
  ownerTabId?: number
}

async function acquireOriginTab(
  origin: string,
  tabUrl: string,
  options: AcquireOriginOptions = {}
): Promise<OriginTabHandle> {
  // Hard ceiling on tab creation/reload: chrome.tabs.create/update
  // have no timeout of their own and a wedged call would otherwise
  // leave session.ready (and every caller awaiting it) pending
  // forever.
  let acquireTimer: ReturnType<typeof setTimeout> | undefined
  const acquireTimeout = new Promise<never>((_resolve, reject) => {
    acquireTimer = setTimeout(() => {
      reject(
        new Error(
          `Acquiring origin tab timed out after ${LOAD_TIMEOUT_MS}ms: ${tabUrl}`
        )
      )
    }, LOAD_TIMEOUT_MS)
  })
  try {
    return await Promise.race([
      acquireOriginTabInner(origin, tabUrl, options),
      acquireTimeout
    ])
  } finally {
    if (acquireTimer) clearTimeout(acquireTimer)
  }
}

async function acquireOriginTabInner(
  origin: string,
  tabUrl: string,
  options: AcquireOriginOptions = {}
): Promise<OriginTabHandle> {
  await anchorStateReady
  // eslint-disable-next-line n/no-unsupported-features/node-builtins
  const isPlayer = new URL(tabUrl).pathname.startsWith("/player/")
  // The provider origin root is not a usable host page: it serves a
  // bare "Cannot GET /" error with no content script, so script
  // execution there can never embed the player. Anchor the tab on
  // example.com instead — a stable page the extension can inject
  // into — and embed the player in an iframe from there.
  const anchorUrl = isPlayer ? "https://example.com/" : tabUrl
  let session = originTabs.get(origin)
  if (session) {
    const alive = await chrome.tabs
      .get(session.tabId)
      .then(() => true)
      .catch(() => false)
    if (!alive) {
      originTabs.delete(origin)
      session = undefined
      // eslint-disable-next-line no-void
      void persistAnchorSessions()
    }
  }
  if (options.reuseExisting && (!session || session.url !== tabUrl))
    throw new Error("No active capture session for this player")
  let shouldEmbed = false
  if (!session) {
    // Open the capture tab next to the user's active tab without
    // activating it. The player checks document visibility/focus, so
    // fake those signals in its frame (see visibility-shim.js) instead
    // of bringing the tab to the foreground.
    const [activeTab] = await chrome.tabs
      .query({ active: true, lastFocusedWindow: true })
      .catch(() => [] as chrome.tabs.Tab[])
    const tab = await chrome.tabs.create({
      url: anchorUrl,
      active: false,
      ...(activeTab?.id !== undefined
        ? { openerTabId: activeTab.id }
        : {}),
      ...(activeTab?.index !== undefined
        ? { index: activeTab.index + 1 }
        : {}),
      ...(activeTab?.windowId !== undefined
        ? { windowId: activeTab.windowId }
        : {})
    })
    if (tab.id === undefined) throw new Error("Failed to create tab")
    session = {
      tabId: tab.id,
      refs: 0,
      ready: waitForTabComplete(tab.id),
      url: tabUrl,
      ...(options.ownerTabId !== undefined
        ? { ownerTabId: options.ownerTabId }
        : {})
    }
    originTabs.set(origin, session)
    // eslint-disable-next-line no-void
    void persistAnchorSessions()
    shouldEmbed = isPlayer
  } else if (
    // A fresh player page must be re-embedded so the harvested
    // pv/token globals belong to this session; playlist and
    // segment requests instead reuse the existing frame context.
    session.url !== tabUrl &&
    isPlayer
  ) {
    // Reload the anchor page before embedding the next episode: the
    // host document stays the same tab, but a fresh document matches
    // the freshly-created anchor state that player boot expects.
    await chrome.tabs
      .update(session.tabId, { url: anchorUrl })
      .catch(() => undefined)
    session.ready = waitForTabComplete(session.tabId)
    session.url = tabUrl
    shouldEmbed = true
  } else if (isPlayer && options.forceEmbedPlayer) {
    session.url = tabUrl
    shouldEmbed = true
  }
  if (
    options.ownerTabId !== undefined &&
    session.ownerTabId !== options.ownerTabId
  )
    session.ownerTabId = options.ownerTabId

  if (session.idleTimer) {
    clearTimeout(session.idleTimer)
    session.idleTimer = undefined
  }
  cancelAnchorClose(session.tabId)
  // eslint-disable-next-line no-void
  void persistAnchorSessions()
  if (options.blockCaptureResources)
    await installCaptureBlockRules(session.tabId).catch(() => undefined)
  if (shouldEmbed)
    startPlayerFrameEmbed(session, tabUrl, options.forceEmbedPlayer)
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
    release: async (
      keepFocused: boolean,
      releaseOptions: ReleaseOptions = {}
    ) => {
      current.refs -= 1
      if (keepFocused) return
      if (current.refs > 0) return
      // Successful harvest: close promptly (3s grace for
      // back-to-back requests on the same origin) instead of
      // keeping the anchor tab around for the full idle window.
      // keepFocused tabs stay open for manual challenge solving.
      const delayMs = releaseOptions.closeNow
        ? 0
        : (releaseOptions.keepOpenMs ?? SESSION_CLOSE_AFTER_USE_MS)
      const cleanup = async (): Promise<void> => {
        if (originTabs.get(origin) === current) originTabs.delete(origin)
        await persistAnchorSessions()
        await removeCaptureBlockRules(current.tabId).catch(() => undefined)
        try {
          await chrome.tabs.remove(current.tabId)
        } catch {
          // Already closed.
        }
      }
      if (delayMs <= 0) {
        await cleanup()
        return
      }
      scheduleAnchorClose(current.tabId, delayMs)
      current.idleTimer = setTimeout(() => {
        // eslint-disable-next-line no-void
        void cleanup()
      }, delayMs)
    }
  }
}

const captureQueues = new Map<string, Promise<unknown>>()

function enqueueCapture<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = captureQueues.get(key) ?? Promise.resolve()
  const run = previous.catch(() => undefined).then(task)
  const tail = run.catch(() => undefined)
  captureQueues.set(key, tail)
  return run.finally(() => {
    if (captureQueues.get(key) === tail) captureQueues.delete(key)
  })
}

async function resolveSessionFrame(
  session: OriginTabHandle,
  playerUrl: string,
  timeoutMs = 5_000
): Promise<number | undefined> {
  let frameId = session.frameId
  if (session.frameReady) {
    const readyFrame = await session.frameReady.catch(() => undefined)
    if (readyFrame !== undefined) frameId = readyFrame
  }
  if (frameId === undefined)
    frameId = await resolvePlayerFrameId(session.tabId, playerUrl, timeoutMs)
  return frameId
}

async function capturePlaylistInTab(
  playerUrl: string,
  origin: string,
  capture: PlayerCaptureRequest,
  sourceTabId?: number
): Promise<PlayerCaptureResult> {
  // Always re-embed the iframe for a fresh capture: a new document
  // gets a fresh per-page `_avsKw` and its own player session while
  // sharing the anchor tab's cookies/storage (same browser profile).
  const session = await acquireOriginTab(origin, playerUrl, {
    blockCaptureResources: true,
    forceEmbedPlayer: true,
    ...(sourceTabId !== undefined ? { ownerTabId: sourceTabId } : {})
  })
  try {
    const ready = await session.ready.catch(() => false)
    if (!ready) return { ok: false, error: "anchor-tab-load-failed" }
    const frameId = await resolveSessionFrame(session, playerUrl)
    if (frameId === undefined)
      return { ok: false, error: "player-frame-unavailable" }
    if (
      !(await waitForChallengeCleared(
        session.tabId,
        frameId,
        CAPTURE_ACCESS_TIMEOUT_MS
      ))
    ) {
      await focusTab(session.tabId)
      return { ok: false, error: "cloudflare-challenge" }
    }
    if (await hasAdblockWarning(session.tabId, frameId)) {
      await focusTab(session.tabId)
      return { ok: false, error: "adblock-blocked" }
    }

    const timeoutMs = Math.max(
      5_000,
      Math.min(capture.timeoutMs ?? CAPTURE_PLAYLIST_TIMEOUT_MS, 60_000)
    )
    const deadline = Date.now() + timeoutMs
    let lastDiag: unknown
    while (Date.now() < deadline) {
      const remaining = Math.max(1_000, deadline - Date.now())
      const result = await executeAgentAction<PlaylistPageResult>(
        session.tabId,
        "capturePlaylist",
        { profile: CAPTURE_PROFILE, timeoutMs },
        frameId,
        Math.min(5_000, remaining)
      )
      if (result?.playlist)
        return { ok: true, playlist: result.playlist }

      if (result?.error) {
        return {
          ok: false,
          error: result.error,
          diag: JSON.stringify(result.diag ?? { body: result.body ?? "" })
        }
      }
      if (result?.diag) lastDiag = result.diag
      await delay(CAPTURE_POLL_INTERVAL_MS)
    }
    return {
      ok: false,
      error: "playlist-capture-timeout",
      diag: JSON.stringify(lastDiag ?? {})
    }
  } catch (error) {
    return { ok: false, error: String(error) }
  } finally {
    await session.release(false)
  }
}

async function closeCaptureSession(
  origin: string
): Promise<PlayerCaptureResult> {
  await anchorStateReady
  const session = originTabs.get(origin)
  if (!session) return { ok: true }
  originTabs.delete(origin)
  if (session.idleTimer) clearTimeout(session.idleTimer)
  cancelAnchorClose(session.tabId)
  await persistAnchorSessions()
  await removeCaptureBlockRules(session.tabId).catch(() => undefined)
  try {
    await chrome.tabs.remove(session.tabId)
  } catch {
    // Already closed.
  }
  return { ok: true }
}

async function captureSegKeysInTab(
  playerUrl: string,
  origin: string,
  capture: PlayerCaptureRequest,
  sourceTabId?: number
): Promise<PlayerCaptureResult> {
  let session: OriginTabHandle
  try {
    session = await acquireOriginTab(origin, playerUrl, {
      blockCaptureResources: true,
      reuseExisting: true,
      ...(sourceTabId !== undefined ? { ownerTabId: sourceTabId } : {})
    })
  } catch (error) {
    return {
      ok: false,
      error: "capture-session-expired",
      diag: String(error)
    }
  }
  try {
    const ready = await session.ready.catch(() => false)
    if (!ready) return { ok: false, error: "anchor-tab-load-failed" }
    const frameId = await resolveSessionFrame(session, playerUrl, 2_000)
    if (frameId === undefined)
      return { ok: false, error: "player-frame-unavailable" }
    const segKeys = capture.segKeys ?? []
    if (!segKeys.length) return { ok: true, segKeys: [] }
    const timeoutMs = Math.max(
      5_000,
      Math.min(capture.timeoutMs ?? 20_000, 60_000)
    )
    const result = await executeAgentAction<{
      ok?: boolean
      error?: string
      resources?: {
        url: string
        ok: boolean
        status?: number
        data?: string
        error?: string
      }[]
    }>(
      session.tabId,
      "fetchResources",
      {
        profile: CAPTURE_PROFILE,
        expectedKw: capture.expectedKw,
        items: segKeys
      },
      frameId,
      timeoutMs
    )
    if (!result) return { ok: false, error: "seg-keys-exec-failed" }
    if (result.ok === false)
      return { ok: false, error: result.error ?? "seg-keys-exec-failed" }
    const segKeyResults: PlayerCaptureSegKeyResult[] = (
      result.resources ?? []
    ).map((item) => ({
      url: item.url,
      ok: item.ok,
      ...(item.status !== undefined ? { status: item.status } : {}),
      ...(item.data !== undefined ? { data: item.data } : {}),
      ...(item.error !== undefined ? { error: item.error } : {})
    }))
    return { ok: true, segKeys: segKeyResults }
  } catch (error) {
    return { ok: false, error: String(error) }
  } finally {
    await session.release(false)
  }
}

/**
 * Run a live player-session capture inside the embedded player
 * iframe: `playlist` waits for the rendered player's `_avsKw` and
 * playlist URL, fetches the raw playlist in-frame and keeps the
 * frame alive briefly; `segKeys` reuses that same frame to fetch
 * every seg-key with proofs computed from the live session.
 */
export async function capturePlayerInTab(
  req: RequestOption,
  capture: PlayerCaptureRequest,
  sourceTabId?: number
): Promise<PlayerCaptureResult> {
  const hasScripting =
    typeof chrome !== "undefined" &&
    typeof chrome.scripting?.executeScript === "function"
  const hasTabsExec =
    typeof chrome !== "undefined" &&
    typeof chrome.tabs?.executeScript === "function"
  if (!hasScripting && !hasTabsExec)
    return { ok: false, error: "main-world-unavailable" }

  let origin: string
  try {
    // eslint-disable-next-line n/no-unsupported-features/node-builtins
    origin = new URL(req.url).origin
  } catch {
    return { ok: false, error: "invalid-player-url" }
  }
  return enqueueCapture(origin, async (): Promise<PlayerCaptureResult> => {
    try {
      if (capture.action === "close") return await closeCaptureSession(origin)
      if (capture.action === "segKeys") {
        return await captureSegKeysInTab(
          req.url,
          origin,
          capture,
          sourceTabId
        )
      }
      return await capturePlaylistInTab(
        req.url,
        origin,
        capture,
        sourceTabId
      )
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })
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
  const body =
    req.data === undefined
      ? { kind: "none" as const }
      : typeof req.data === "string"
        ? { kind: "text" as const, text: req.data }
        : {
            kind: "form" as const,
            entries: Object.entries(req.data).map(
              ([key, value]) => [key, String(value)] as [string, string]
            )
          }
  return executeAgentAction<RequestResponse>(
    tabId,
    "fetchWithHarvest",
    {
      profile: CAPTURE_PROFILE,
      url: req.url,
      method: req.method ?? "GET",
      headers: req.headers ?? {},
      responseType: req.responseType ?? "text",
      body
    },
    frameId
  )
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
      const isPlayerRequest = new URL(req.url).pathname.startsWith("/player/")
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

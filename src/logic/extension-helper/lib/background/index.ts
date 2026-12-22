/* eslint-disable no-undef */

import { onMessage } from "@tachibana-shin/webext-bridge/background"
import { serialize } from "cookie"
import browser from "webextension-polyfill"

import referrersDefault from "../../map-referer.json"
import { arrayBufferToBase64 } from "../logic/arrayBufferToBase64"
import {
  adblockBlockedError,
  classifyResponse,
  cloudflareChallengeError
} from "../logic/detect-challenge"

import { getReferrers } from "./logic/get-referrers"
import { installReferrers } from "./logic/install-referers"
import {
  capturePlayerInTab,
  openFocusedTab,
  runRequestInTab
} from "./logic/tab-request"

// setup install rules default
// Rule-install failures must never reject `setup`: every background
// fetch awaits it, and the rules are an optimization, not a hard
// dependency (tab transport works without them).
const setup = Promise.all(
  [
    // installReferrers returns a plain uninstall function on the
    // MV2 path, so normalize to promises before attaching .catch.
    Promise.resolve(installReferrers(referrersDefault)),
    getReferrers().then((referrers) =>
      installReferrers(referrers as Record<string, string>)
    )
  ].map((p) =>
    p.catch((err: unknown) => {
      console.warn("[ext] installReferrers failed, continuing", err)
    })
  )
)

onMessage<Record<string, string>>("set:referrers", async ({ data }) => {
  await setup
  await installReferrers(data)
})
export interface RequestResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  headers: Record<string, any>
  data: string | ArrayBuffer
  url: string
  status: number
}

export type PlayerCaptureSegKey = {
  url: string
  /** `X-Seg-Proof` value computed by the caller from the live `_avsKw`. */
  proof?: string
  /** `X-Client-Env` fingerprint bound to the rendered session. */
  env?: string
}

export type PlayerCaptureRequest = {
  action: "playlist" | "segKeys" | "close"
  /** Reject seg-key fetches when the frame's `_avsKw` rotated. */
  expectedKw?: string
  segKeys?: PlayerCaptureSegKey[]
  timeoutMs?: number
}

export type PlayerCapturePlaylist = {
  body: string
  headers: Record<string, string>
  kw: string
  /** `_avsKwT` clock captured from the page (server epoch + load time). */
  kwT?: unknown
  envHash: string
  origin: string
  playlistUrl: string
  harden: boolean
  hardenShadow: boolean
}

export type PlayerCaptureSegKeyResult = {
  url: string
  ok: boolean
  status?: number
  /** Base64-encoded raw response bytes (wrapped or plain key). */
  data?: string
  error?: string
}

export type PlayerCaptureResult = {
  ok: boolean
  error?: string
  diag?: string
  playlist?: PlayerCapturePlaylist
  segKeys?: PlayerCaptureSegKeyResult[]
}

export type RequestOption = Pick<
  RequestInit,
  | "method"
  | "cache"
  | "integrity"
  | "keepalive"
  | "redirect"
  | "referrerPolicy"
  | "window"
> & {
  url: string
  headers?: Record<string, string>
  responseType?: "arraybuffer" | "json" | "text"
  signalId?: string | true
  data?: Record<string, number | string | boolean> | string
  /**
   * Force the request to be sent from inside a background tab on the
   * target origin (opened, loaded and waited on first), skipping the
   * plain background fetch entirely.
   */
  forceTab?: boolean
  /**
   * Run a live player-session capture instead of a plain HTTP request.
   * The request URL is the player page to embed; playlist and seg-key
   * fetches execute inside that rendered frame.
   */
  playerCapture?: PlayerCaptureRequest
}

// eslint-disable-next-line functional/no-classes
const eventsAbort = new (class EventsAbort {
  // eslint-disable-next-line func-call-spacing
  private readonly store = new Map<string, () => void>()

  constructor() {
    onMessage<{ signalId: string }>(
      "http:aborted",
      ({ data: { signalId } }) => {
        eventsAbort.store.get(signalId)?.()
      }
    )
  }

  on(id: string, fn: () => void) {
    this.store.set(id, fn)

    return () => this.store.delete(id)
  }
})()

async function fetchFromBackground(
  { url, headers, responseType, method, data }: RequestOption,
  signal?: AbortSignal
): Promise<RequestResponse> {
  // eslint-disable-next-line functional/no-let
  let form: FormData | string | undefined
  if (data) {
    if (typeof data === "object") {
      form = new FormData()

      Object.entries(data ?? {}).forEach(([key, val]) =>
        (form as FormData).append(key, val as string)
      )
    } else {
      form = data
    }
  }

  await setup

  if (headers?.["c-cookie"]) await setCookie(url, headers["c-cookie"])

  let res: Response
  try {
    res = await fetch(url, {
      headers: new Headers(headers),
      credentials: "include",
      signal,
      method,
      body: form
    })
  } catch (err) {
    // A network-level rejection here (ERR_BLOCKED_BY_CLIENT from
    // another extension's declarativeNetRequest rules, e.g. an
    // adblocker) surfaces as a generic TypeError. Tag it so the
    // app can tell the user to whitelist instead of showing a
    // bare 403/network failure.
    if (err instanceof TypeError) {
      throw adblockBlockedError(
        url,
        `ERR_ADBLOCK_BLOCKED: ${err.message} (${url})`
      )
    }
    throw err
  }

  return {
    headers: await mergeSetCookie(res.headers, res.url),
    data:
      responseType === "arraybuffer"
        ? await res.arrayBuffer().then(arrayBufferToBase64)
        : await res.text(),
    url: res.url,
    status: res.status
  }
}

async function sendRequest(
  req: RequestOption,
  sourceTabId?: number
): Promise<RequestResponse> {
  const { signalId } = req

  // eslint-disable-next-line functional/no-let
  let signal: AbortSignal | undefined
  // eslint-disable-next-line functional/no-let
  let cancelAbort: (() => void) | undefined

  if (signalId) {
    const controller = new AbortController()
    signal = controller.signal
    if (signalId === true) {
      controller.abort()
    } else {
      // init abortcontroller
      cancelAbort = eventsAbort.on(signalId, () => {
        controller.abort()
        cancelAbort?.()
      })
    }
  }

  const fallbackFetch = () => fetchFromBackground(req, signal)

  try {
    if (req.playerCapture) {
      const result = await capturePlayerInTab(
        req,
        req.playerCapture,
        sourceTabId
      )
      return {
        headers: {},
        data: JSON.stringify(result),
        url: req.url,
        status: 200
      } as RequestResponse
    }

    if (req.forceTab) return await runRequestInTab(req, fallbackFetch)

    const res = await fetchFromBackground(req, signal)
    const classification = classifyResponse({
      status: res.status,
      headers: res.headers,
      bodyText: typeof res.data === "string" ? res.data : undefined
    })

    if (classification === "ok") return res

    if (classification === "cloudflare") {
      await openFocusedTab(req.url).catch(() => undefined)
      throw cloudflareChallengeError(req.url)
    }

    // Empty body / JavaScript gate: retry from a background tab on the
    // target origin, then fail with the tab focused if still blocked.
    return await runRequestInTab(req, fallbackFetch)
  } finally {
    cancelAbort?.()
  }
}

onMessage<RequestOption, string>(
  "http:request",
  ({ data, sender }): Promise<RequestResponse> =>
    sendRequest(data, sender?.tabId)
)

// Only account endpoints (login/session handling in desktop-web) read the
// synthesized set-cookie header; skip the cookies.getAll round-trip for
// every other request.
async function mergeSetCookie(headers: Headers, url: string) {
  // eslint-disable-next-line n/no-unsupported-features/es-builtins, @typescript-eslint/no-explicit-any
  const obj = Object.fromEntries((headers as unknown as any).entries())

  // eslint-disable-next-line n/no-unsupported-features/node-builtins
  if (!new URL(url).pathname.startsWith("/account/")) return obj

  obj["set-cookie"] = (await browser.cookies.getAll({ url }))
    .map((item) =>
      serialize(item.name, item.value, {
        ...item,
        sameSite: "none",
        ...(item.expirationDate
          ? { expires: new Date(Date.now() + item.expirationDate) }
          : {})
      })
    )
    .join(",")

  return obj
}

async function setCookie(url: string, cookie: string) {
  return Promise.all(
    cookie.split(";").map(async (item) => {
      const equal = item.indexOf("=")
      if (equal === -1) return

      const name = item.slice(0, equal)
      const value = item.slice(equal + 1)

      await chrome.cookies.set({
        // eslint-disable-next-line n/no-unsupported-features/node-builtins
        domain: new URL(url).hostname,
        name,
        path: "/",
        value,
        url,
        httpOnly: true,
        secure: false,
        storeId: "0"
      })
    })
  )
}

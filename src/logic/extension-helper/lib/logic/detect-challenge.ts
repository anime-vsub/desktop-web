import { CAPTURE_PROFILE } from "../generated/capture-profile"

export type ResponseClassification = "ok" | "cloudflare" | "needs-js"

export interface ClassifiableResponse {
  status: number
  headers: Record<string, string>
  /** Decoded body text for text/json responses; undefined for binary. */
  bodyText?: string
}

const challengeMarkers = CAPTURE_PROFILE.markers.challenge

/**
 * - "cloudflare": Cloudflare is demanding verification. The caller should
 *   fail the request, and open the target page focused for the user to
 *   solve it manually.
 * - "needs-js": the response is empty or looks like a JavaScript gate
 *   (the condition that opens the headless WebView in the Android app).
 *   The caller should retry the request from a real page context.
 * - "ok": anything else, including genuine HTTP errors.
 */
export function classifyResponse({
  status,
  headers,
  bodyText
}: ClassifiableResponse): ResponseClassification {
  const body = bodyText ?? ""
  const lowerBody = body.toLowerCase()
  const contentType = headers["content-type"] ?? ""

  if ((headers["cf-mitigated"] ?? "").includes("challenge")) return "cloudflare"

  if (
    contentType.includes("text/html") &&
    challengeMarkers.edgeBlockStatuses.includes(status) &&
    challengeMarkers.edgeBlockHeader &&
    Boolean(headers[challengeMarkers.edgeBlockHeader.toLowerCase()])
  )
    return "cloudflare"

  if (
    status >= 403 &&
    status <= 599 &&
    challengeMarkers.errorStatusBodyIncludes.some((marker) =>
      lowerBody.includes(marker.toLowerCase())
    )
  )
    return "cloudflare"

  if (
    challengeMarkers.responseBodyIncludes.some(
      (keyword) =>
        body.includes(keyword) || lowerBody.includes(keyword.toLowerCase())
    )
  )
    return "cloudflare"

  // JS redirect gate: an HTML shell with an empty title (see ~/app).
  if (
    contentType.includes("text/html") &&
    challengeMarkers.needsJsHtmlMarker &&
    body.includes(challengeMarkers.needsJsHtmlMarker)
  )
    return "needs-js"

  if (
    challengeMarkers.jsRequiredBodyIncludes.some((marker) =>
      lowerBody.includes(marker.toLowerCase())
    )
  )
    return "needs-js"

  if (bodyText !== undefined && status === 200 && bodyText.trim() === "")
    return "needs-js"

  return "ok"
}

export const CLOUDFLARE_CHALLENGE_CODE = "CLOUDFLARE_CHALLENGE"

export function cloudflareChallengeError(
  url: string,
  message = `Cloudflare challenge requires manual verification: ${url}`
): Error {
  return Object.assign(new Error(message), {
    code: CLOUDFLARE_CHALLENGE_CODE,
    url
  })
}

export const ADBLOCK_BLOCKED_CODE = "ERR_ADBLOCK_BLOCKED"

// Visible-text markers of a provider anti-adblock interstitial. The
// player origin (storage.googleapiscdn.com) loads an ad script and
// overlays a warning instead of initializing the player when an
// adblocker blocks it, so the tab transport sees no player globals
// and the app only surfaces a bare 403.
const adblockBodyIncludes = CAPTURE_PROFILE.markers.adblock.bodyIncludes

export function looksLikeAdblockWarning(text: string): boolean {
  const lowerText = text.toLowerCase()
  return adblockBodyIncludes.some((marker) =>
    lowerText.includes(marker.toLowerCase())
  )
}

export function adblockBlockedError(
  url: string,
  message = `${ADBLOCK_BLOCKED_CODE}: request blocked by an adblocker: ${url}`
): Error {
  return Object.assign(new Error(message), {
    code: ADBLOCK_BLOCKED_CODE,
    url
  })
}

/* eslint-disable no-undef */
import allowlist from "../../../allowlist.yaml"

import { createRule } from "./create-rule"
import { installRules } from "./install-rules"

const referrersInstalled = new Set<string>()
// eslint-disable-next-line @typescript-eslint/no-empty-function
const NOOP = () => {}

export function installReferrer(name: string, value: string) {
  if (referrersInstalled.has(name)) return NOOP
  referrersInstalled.add(name)

  return installRules(createRule(name, value))
}
// The /player/* route on googleapiscdn sits behind a Cloudflare gate
// that only lets iframe-style navigations through (the same
// Sec-Fetch-* set the Android app sends). A background fetch cannot
// set those forbidden headers itself, so rewrite them at the network
// layer for that route. Do not touch /playlist/*: the rendered
// player issues its playlist XHR with CORS fetch metadata, and
// rewriting it to iframe/navigate makes the edge reject the token
// with 403 "Invalid session".
const PLAYER_FETCH_RULE: chrome.declarativeNetRequest.Rule = {
  id: 990_001,
  priority: 1,
  action: {
    type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
    requestHeaders: [
      {
        header: "Sec-Fetch-Dest",
        operation: chrome.declarativeNetRequest.HeaderOperation.SET,
        value: "iframe"
      },
      {
        header: "Sec-Fetch-Mode",
        operation: chrome.declarativeNetRequest.HeaderOperation.SET,
        value: "navigate"
      },
      {
        header: "Sec-Fetch-Site",
        operation: chrome.declarativeNetRequest.HeaderOperation.SET,
        value: "cross-site"
      }
    ]
  },
  condition: {
    regexFilter:
      "^https://(storage|stream)\\.googleapiscdn\\.com/player/",
    resourceTypes: [chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST]
  }
}

// Segment files on googleapiscdn are fetched cross-origin by the
// player but served without CORS headers for non-allowlisted
// origins. The fragment-based CORS rule in create-rule never
// matches under MV3 (URL fragments are excluded from DNR matching),
// so grant CORS by host/path instead, limited to the allowlist
// initiator domains.
const MEDIA_CORS_RULE: chrome.declarativeNetRequest.Rule = {
  id: 990_002,
  priority: 2,
  action: {
    type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
    requestHeaders: [
      {
        header: "Referer",
        operation: chrome.declarativeNetRequest.HeaderOperation.SET,
        value: "https://animevietsub.id/"
      },
      {
        // Segment tokens are issued to the player session; an
        // Origin from the app's own domain (dev localhost, or any
        // non-allowlisted host) gets a flat 403 from the origin.
        header: "Origin",
        operation: chrome.declarativeNetRequest.HeaderOperation.REMOVE
      }
    ],
    responseHeaders: [
      {
        header: "Access-Control-Allow-Origin",
        operation: chrome.declarativeNetRequest.HeaderOperation.SET,
        value: "*"
      },
      {
        header: "Access-Control-Allow-Methods",
        operation: chrome.declarativeNetRequest.HeaderOperation.SET,
        value: "PUT, GET, HEAD, POST, DELETE, OPTIONS"
      },
      {
        header: "Access-Control-Allow-Headers",
        operation: chrome.declarativeNetRequest.HeaderOperation.SET,
        value: "*"
      }
    ]
  },
  condition: {
    regexFilter:
      "^https://(storage|stream)\\.googleapiscdn\\.com/(chunks|hls)/",
    resourceTypes: [
      chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
      chrome.declarativeNetRequest.ResourceType.MEDIA,
      chrome.declarativeNetRequest.ResourceType.IMAGE
    ],
    initiatorDomains: allowlist.hosts
  }
}

// The two static rules below must be installed exactly once:
// installReferrers runs for both the default and stored referer
// sets at startup, and re-adding ids 990001/990002 in the second
// call races the first call's uninstall/add sequence.
// eslint-disable-next-line functional/no-let
let staticRulesInstalled = false

export function installReferrers(referers: Record<string, string>) {
  const rules = Object.entries(referers).reduce((rules, [name, value]) => {
    rules.push(...createRule(name, value))
    return rules
  }, [] as chrome.declarativeNetRequest.Rule[])
  if (!staticRulesInstalled) {
    staticRulesInstalled = true
    rules.push(PLAYER_FETCH_RULE, MEDIA_CORS_RULE)
  }
  if (__DEV__) console.log(rules)
  return installRules(rules)
}

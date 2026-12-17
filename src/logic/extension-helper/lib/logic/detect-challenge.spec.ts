import { describe, expect, test } from "vitest"

import { classifyResponse } from "./detect-challenge"

const jsonHeaders = { "content-type": "application/json" }

describe("classifyResponse", () => {
  test("cloudflare via cf-mitigated header", () => {
    expect(
      classifyResponse({
        status: 403,
        headers: { ...jsonHeaders, "cf-mitigated": "challenge" },
        bodyText: "Forbidden"
      })
    ).toBe("cloudflare")
  })

  test("cloudflare via body markers on error status", () => {
    expect(
      classifyResponse({
        status: 503,
        headers: { "content-type": "text/html" },
        bodyText: "<title>Just a moment...</title> cf-challenge ray-id"
      })
    ).toBe("cloudflare")
  })

  test("ray-id alone on 200 is not a challenge", () => {
    expect(
      classifyResponse({
        status: 200,
        headers: jsonHeaders,
        bodyText: "{\"ray-id\":\"abc\"}"
      })
    ).toBe("ok")
  })

  test("js redirect shell with empty title needs-js", () => {
    expect(
      classifyResponse({
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
        bodyText: "<html><head><title></title></head><body></body></html>"
      })
    ).toBe("needs-js")
  })

  test("cf js gate markers need-js", () => {
    expect(
      classifyResponse({
        status: 200,
        headers: jsonHeaders,
        bodyText: "window._cf_chl_opt = {}"
      })
    ).toBe("needs-js")
  })

  test("empty 200 text body needs-js", () => {
    expect(
      classifyResponse({ status: 200, headers: jsonHeaders, bodyText: "  " })
    ).toBe("needs-js")
  })

  test("empty 204 is ok", () => {
    expect(
      classifyResponse({ status: 204, headers: jsonHeaders, bodyText: "" })
    ).toBe("ok")
  })

  test("binary responses skip the empty-body check", () => {
    expect(
      classifyResponse({ status: 200, headers: jsonHeaders })
    ).toBe("ok")
  })

  test("normal json is ok", () => {
    expect(
      classifyResponse({
        status: 200,
        headers: jsonHeaders,
        bodyText: "{\"hello\":\"world\"}"
      })
    ).toBe("ok")
  })

  test("plain 403 without markers is ok (genuine HTTP error)", () => {
    expect(
      classifyResponse({
        status: 403,
        headers: jsonHeaders,
        bodyText: "Forbidden"
      })
    ).toBe("ok")
  })
})

import { describe, expect, test } from "vitest"

import { descrambleContent, extractPv } from "./decrypt-player"

describe("extractPv", () => {
  test("runs the inline script against a parsed DOM", () => {
    const html = [
      "<html><body><script>",
      "var A=document.createElement('div');",
      "A.innerHTML='<span data-x=\"1\"></span><span data-x=\"2\"></span><u></u>';",
      "var s1=973962,s2=267012;",
      "s2=(s2+s1*((A.querySelectorAll('[data-x]').length)+1))%999983;",
      "s1=(s1*98756+(A.getElementsByTagName('u').length)+281)%1000003;",
      "window._avsPv=s1.toString(36)+'.'+s2.toString(36);",
      "</script></body></html>"
    ].join("")

    expect(extractPv(html)).toBe("6hsq.41sl")
  })

  test("returns empty string when no pv script exists", () => {
    expect(extractPv("<html><body>no player</body></html>")).toBe("")
  })

  test("accepts a precomputed pv assignment", () => {
    expect(extractPv('<script>window._avsPv = "abc.123"</script>')).toBe(
      "abc.123"
    )
  })
})

describe("descrambleContent", () => {
  test("seed is parseInt(etag, 16) prefix like JS", () => {
    expect(
      descrambleContent(
        "abcdefgh",
        "E7V4mwb0HrmosYIQN2GYRNwN5PD24kE70NGt83W-zvA"
      )
    ).toBe("behagdcf")
  })

  test("no hex prefix behaves like parseInt NaN -> f7(0)", () => {
    expect(
      descrambleContent(
        "abcdefgh",
        "JEIHTLAt9hAVDmIuYhjY99ED0Je0mRgpND1NcLIcDRY"
      )
    ).toBe("cfadgbeh")
  })

  test("0x prefix is skipped by parseInt radix 16", () => {
    expect(descrambleContent("0123456789abcdef", "0xABCDEFGH")).toBe(
      "20fc536487e1a9bd"
    )
  })
})

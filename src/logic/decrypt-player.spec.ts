import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { beforeAll, describe, expect, test } from "vitest"

import {
  decryptSegmentUrlWasm,
  descrambleContent,
  evalPv,
  extractAvsKw,
  initAvsCore,
  makeSegProof,
  segKeyId,
  unwrapSegKey
} from "./avs-wasm"

const fixture = (name: string) =>
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      "avs-core/tests/fixtures",
      name
    ),
    "utf8"
  )

beforeAll(async () => {
  await expect(initAvsCore("http://localhost:3000")).resolves.toBe(true)
}, 60_000)

describe("descrambleContent (avs-core)", () => {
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

describe("decryptSegmentUrl (avs-core)", () => {
  const url =
    "https://stream.googleapiscdn.com/hls/0123456789abcdef01234567.ts?e=xC81NfYYQ1b0hG0QKdopkwkP1IhEkhzAhvsSl028nXMN_m5JYb9aP-PBgN46WxMEfzuXjPbS&i=7&token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhdnMtdXNlciIsImp0aSI6InhzeDN4c3hzeGx4b3hueC14a3hleHl4LXhveGR4ZHhjeGh4YXhyeHN4LXh0eGV4c3h0In0.sig"

  test("decodes the placeholder URL (WebCrypto-generated vector)", () => {
    expect(decryptSegmentUrlWasm(url)).toBe(
      "https://lh3.googleusercontent.com/example-segment-file"
    )
  })

  test("non-placeholder URLs pass through unchanged", () => {
    const plain = "https://example.com/seg.ts?x=1"
    expect(decryptSegmentUrlWasm(plain)).toBe(plain)
  })
})

describe("evalPv (avs-core Boa+Taffy)", () => {
  test("pv1 fixture (non-layout script)", () => {
    const result = evalPv(fixture("pv1.html"), "")
    expect(result?.pv).toBe(fixture("pv1.expected").trim())
  })

  test("pv4 fixture (layout script with token transform)", () => {
    const result = evalPv(fixture("pv4.html"), fixture("pv4.token").trim())
    expect(result?.pv).toBe(fixture("pv4.expected").trim())
    expect(result?.sk).toBe(fixture("pv4-sk.expected").trim())
  })

  test("extracts the per-page _avsKw for seg-key proofs", () => {
    expect(
      extractAvsKw('<script>window._avsKw = "94aa27674bca6f28"</script>')
    ).toBe("94aa27674bca6f28")
    expect(extractAvsKw("<script>1</script>")).toBeUndefined()
  })
})

describe("seg-key proof helpers (avs-core)", () => {
  test("segKeyId follows the loader regex", () => {
    expect(
      segKeyId(
        "https://stream.googleapiscdn.com/seg-key/YgYSmRs2IVwEA8GNAAD0OncPghvlspmf?v=abc&w=1&token=x"
      )
    ).toBe("YgYSmRs2IVwEA8GNAAD0OncPghvlspmf")
    expect(segKeyId("https://x/seg-key/short?v=1")).toBeUndefined()
  })

  test("proof format and plain 16-byte unwrap passthrough", () => {
    const kw = new TextEncoder().encode("94aa27674bca6f28d4a9e5fe1b33536e")
    const segId = "YgYSmRs2IVwEA8GNAAD0OncPghvlspmf"
    const nonce = Uint8Array.from({ length: 16 }, (_, i) => i)
    const proof = makeSegProof(kw, segId, nonce)
    const [half1, half2] = proof.split(".")
    expect(half1).toHaveLength(22)
    expect(half2).toHaveLength(16)

    const key = Uint8Array.from({ length: 16 }, (_, i) => 0xa0 + i)
    expect(unwrapSegKey(kw, segId, half1 ?? "", "", key)).toEqual(key)

    const v2Proof = makeSegProof(kw, segId, nonce, "b3token")
    const [version, b3, half1V2, half2V2] = v2Proof.split(".")
    expect(version).toBe("2")
    expect(b3).toBe("b3token")
    expect(half1V2).toHaveLength(22)
    expect(half2V2).toHaveLength(16)
    expect(unwrapSegKey(kw, segId, half1V2 ?? "", "b3token", key)).toEqual(key)
  })
})

import {
  C_URL,
  getHostCurl,
  HOST_CURL,
  refreshHostCurl,
  setHostCurl
} from "src/constants"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import { redirectOldDomainCDN } from "./redirectOldDomainCDN"

function createFakeStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value))
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    }
  }
}

describe("dynamic host curl", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createFakeStorage())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    setHostCurl(HOST_CURL)
  })

  test("setHostCurl updates C_URL, getHostCurl and localStorage", () => {
    expect(setHostCurl("animevietsub.pl")).toBe(true)
    expect(getHostCurl()).toBe("animevietsub.pl")
    expect(C_URL).toBe("https://animevietsub.pl")
    expect(localStorage.getItem("dynamic_host")).toBe("animevietsub.pl")
  })

  test("setHostCurl rejects invalid or unchanged hosts", () => {
    expect(setHostCurl("example.com")).toBe(false)
    expect(setHostCurl(HOST_CURL)).toBe(false)
    expect(getHostCurl()).toBe(HOST_CURL)
  })

  test("refreshHostCurl adopts the host from transform.json", async () => {
    setHostCurl("animevietsub.pl")
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ host: "animevietsub.zone" })
      }))
    )

    await expect(refreshHostCurl()).resolves.toBe(true)
    expect(getHostCurl()).toBe("animevietsub.zone")
    expect(C_URL).toBe("https://animevietsub.zone")
    expect(localStorage.getItem("dynamic_host")).toBe("animevietsub.zone")
  })

  test("redirectOldDomainCDN rewrites to the current host", () => {
    setHostCurl("animevietsub.zone")
    expect(redirectOldDomainCDN("https://animevietsub.pl/phim/x")).toBe(
      "https://animevietsub.zone/phim/x"
    )
    expect(redirectOldDomainCDN("https://animevietsub.sale/phim/x")).toBe(
      "https://animevietsub.zone/phim/x"
    )
  })
})

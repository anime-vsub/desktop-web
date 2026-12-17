import type { GetOption } from "client-ext-animevsub-helper"
import { Http } from "client-ext-animevsub-helper"
import { i18n } from "src/boot/i18n"
import { C_URL, refreshHostCurl } from "src/constants"

import { redirectOldDomainCDN } from "./redirectOldDomainCDN"

let hostRefreshPromise: Promise<boolean> | null = null

function ensureHostRefresh(): Promise<boolean> {
  // Awaited by the first request so it never goes out to a stale host
  // from a previous session's cache; refreshHostCurl reloads the page
  // itself when the host actually changed.
  hostRefreshPromise ??= refreshHostCurl()
  return hostRefreshPromise
}

const noExt = () =>
  Promise.reject(
    Object.assign(
      new Error(
        i18n.global.t(
          "trang-web-can-extension-animevsub-helper-de-hoat-dong-binh-thuong"
        )
      ),
      { extesionNotExists: true }
    )
  )

async function httpGet(
  url: string | GetOption,
  headers?: Record<string, string>
) {
  await ensureHostRefresh()
  console.log("get: ", url)

  const response = await Http.get(
    typeof url === "object"
      ? { ...url, url: redirectOldDomainCDN(url.url) }
      : {
          url: url.includes("://")
            ? redirectOldDomainCDN(url)
            : C_URL + url + "#animevsub-vsub",
          headers
        }
  ).then((response) => {
    if (response.status === 403 || response.status === 520) {
      console.log("response fail")
    }

    return response
  })

  console.log("get-result: ", response)

  if (response.status !== 200 && response.status !== 201) throw response

  return response as Omit<typeof response, "data"> & { data: string }
}

async function httpPost(
  url: string,
  data: Record<string, number | string | boolean>,
  headers?: Record<string, string>
) {
  await ensureHostRefresh()
  console.log("post: ", {
    url: C_URL + url,
    data,
    headers
  })

  const response = await Http.post({
    url: C_URL + url + "#animevsub-vsub",
    headers,
    data
  })

  console.log("post-result: ", response)

  if (response.status !== 200 && response.status !== 201) throw response

  return response as Omit<typeof response, "data"> & { data: string }
}

export const get = Http.version ? httpGet : noExt
export const post = Http.version ? httpPost : noExt

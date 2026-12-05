import type AccountInfoParser from "src/apis/parser/account/info"
import Worker from "src/apis/workers/account/info?worker"
import { PostWorker } from "src/apis/wrap-worker"
import { get } from "src/logic/http"

/**
 * Always asks the site (via the extension, which shares the browser
 * cookie store with the real site) whether we are logged in.
 * Returns the parsed user, or null when not logged in.
 */
export async function GetUser() {
  const { data: html } = await get("/account/info")

  if (!html.includes("user-name-text")) return null

  return PostWorker<typeof AccountInfoParser>(Worker, html)
}

import { i18n } from "src/boot/i18n"
import { get } from "src/logic/http"
import { useAuthStore } from "stores/auth"

export async function AjaxLike(id: string, value: boolean) {
  const authStore = useAuthStore()

  if (!(await authStore.requireLogin()))
    throw new Error(
      i18n.global.t("errors.require_login_to", [
        i18n.global.t("theo-doi-anime-nay")
      ])
    )

  const { data } = await get(
    `/ajax/notification?Bookmark=true&filmId=${id}&type=${
      value ? "add" : "remove"
    }`
  )

  return parseInt(data)
}

export async function checkIsLike(id: string) {
  const authStore = useAuthStore()

  if (!(await authStore.checkLogin()))
    throw new Error("REQUIRE_LOGiN_TO_FETCH_LIKE")

  const { data } = await get(`/ajax/notification?Bookmark=true&filmId=${id}`)

  return JSON.parse(data).status === 1
}

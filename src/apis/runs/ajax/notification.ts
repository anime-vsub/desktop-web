import type AjaxNotificationParser from "src/apis/parser/ajax/notification"
import Worker from "src/apis/workers/ajax/notification?worker"
import { PostWorker } from "src/apis/wrap-worker"
import { get } from "src/logic/http"
import { useAuthStore } from "stores/auth"

export async function AjaxNotification() {
  const authStore = useAuthStore()

  if (!(await authStore.checkLogin())) throw new Error("NOT_LOGIN")

  const { data: json } = await get("/ajax/notification?notif=true")

  const data = JSON.parse(json)

  if (data.html.toLowerCase() === "not login")
    // {status: 0, html: 'Not login', total: 0}

    throw new Error(
      // data.html.toLowerCase() === "not login"
      // ?
      "NOT_LOGIN"
      // : i18n.global.t("errors.loi-khong-xac-dinh-khi", [
      //     i18n.global.t("cap-nhat-thong-bao")
      //   ])
    )

  return {
    items: await PostWorker<typeof AjaxNotificationParser>(Worker, data.html),
    max: parseInt(data.total)
  }
}

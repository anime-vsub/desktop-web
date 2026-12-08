/* eslint-disable camelcase */

import {
  getAnalytics,
  logEvent,
  setUserId,
  setUserProperties
} from "@firebase/analytics"
import cookie from "js-cookie"
import { defineStore } from "pinia"
import sha256 from "sha256"
import { GetUser } from "src/apis/runs/get-user"
import { i18n } from "src/boot/i18n"
import { supabase } from "src/boot/supabase"
import { post } from "src/logic/http"
import { openLoginTab } from "src/logic/open-login-tab"
import type { Ref } from "vue"
import { computed, nextTick, ref, toRaw, watch } from "vue"

interface User {
  avatar?: string
  email: string // const
  name: string // const
  sex: string
  username: string
}

let syncCookie: ((ref: Ref<unknown>, name: string) => void) | null = null
if (typeof BroadcastChannel !== "undefined") {
  const broad = new BroadcastChannel("sync_cookie")

  const cbs: Set<
    (event: MessageEvent<{ name: string; value: unknown }>) => void
  > = new Set()
  broad.onmessage = (event) => cbs.forEach((cb) => cb(event))

  syncCookie = function syncCookie(ref: Ref<unknown>, name: string) {
    let paused = false
    cbs.add(async (event) => {
      if (event.data.name === name) {
        paused = true
        ref.value = event.data.value
        await nextTick()
        paused = false
      }
    })

    watch(ref, (ref) => {
      if (!paused)
        broad.postMessage({
          name,
          value: toRaw(ref)
        })
      else console.info("[cookie sync]: bypass emit")
    })
  }
}

export const useAuthStore = defineStore("auth", () => {
  const analytics = getAnalytics()

  const user_data = ref(parseJSON(cookie.get("user_data")) as null | User)

  syncCookie?.(user_data, "user_data")

  const user = computed(() => {
    return user_data.value
  })
  const uid = computed(() => {
    if (!user_data.value) return null
    return sha256(user_data.value.email + user_data.value.name)
  })
  // Login state lives in the browser cookie store shared with the real
  // site (via the extension), so the cached user is only a display
  // hint; checkLogin() below always re-asks the site.
  const isLogged = computed(() => {
    return !!user_data.value
  })

  function setUser(value: User) {
    user_data.value = value
    cookie.set("user_data", JSON.stringify(value), {
      expires: 30,
      sameSite: "None",
      secure: true
    })
  }
  function deleteUser() {
    user_data.value = null
    cookie.set("user_data", "", { expires: -1 })
  }
  // ** actions **
  async function checkLogin(): Promise<User | null> {
    try {
      const data = await GetUser()

      if (!data) {
        deleteUser()
        return null
      }

      setUser({
        avatar: data.avatar,
        email: data.email,
        name: data.name,
        sex: data.sex,
        username: data.username
      })

      return user_data.value
    } catch {
      // Network error: keep the cached user as a display hint.
      return user_data.value
    }
  }
  async function requireLogin(): Promise<boolean> {
    if (await checkLogin()) return true

    openLoginTab()
    return false
  }
  async function logout() {
    // Only the local display cache is cleared; the real site session
    // lives in the shared browser cookies and ends on the site itself.
    deleteUser()

    logEvent(analytics, "logout")
  }
  async function changePassword(newPassword: string) {
    if (!user_data.value)
      throw new Error(
        i18n.global.t("errors.require_login_to", [
          i18n.global.t("thay-doi-mat-khau")
        ])
      )

    await post(
      "/account/info/",
      {
        "User[hoten]": user_data.value.username,
        "User[gender]": user_data.value.sex,
        "User[password]": newPassword,
        submit: "Cập nhật"
      }
    ).catch((res) => {
      // eslint-disable-next-line promise/no-return-wrap
      if (res.status === 302 && res.data) return Promise.resolve(res)

      // eslint-disable-next-line promise/no-return-wrap
      return Promise.reject(res)
    })
  }

  // Analytics
  watch(
    user_data,
    (user_data) =>
      setUserProperties(analytics, {
        sex: user_data?.sex ?? "unknown"
      }),
    { immediate: true }
  )
  watch(uid, (uid) => setUserId(analytics, uid ?? null), { immediate: true })

  watch(
    uid,
    async (uid) => {
      if (!uid || !user_data.value) return

      await supabase
        .rpc("upsert_user", {
          p_uuid: uid,
          p_email: user_data.value?.email,
          p_name: user_data.value?.name
        })
        .throwOnError()
    },
    { immediate: true }
  )

  // Always re-ask the site on startup: the user may have logged
  // in (or out) on the real site since this cache was written.
  void checkLogin()

  return {
    user_data,
    user,
    uid,
    isLogged,
    setUser,
    deleteUser,
    checkLogin,
    requireLogin,
    logout,
    changePassword
  }
})

function parseJSON(value?: string) {
  if (!value) return null

  try {
    return JSON.parse(value) ?? null
  } catch {
    return null
  }
}

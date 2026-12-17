import { Notify } from "quasar"
import { AjaxLike, checkIsLike } from "src/apis/runs/ajax/like"
import { i18n } from "src/boot/i18n"
import { useAuthStore } from "stores/auth"
import { computed, ref, watch } from "vue"

/**
 * Follow state for one anime, shared by hover cards. It mirrors the
 * detail page: the server is the only source of truth, so the button
 * shows a spinner while `checkIsLike` or `AjaxLike` is running instead
 * of an optimistic toggle. `initialize` is called when the hover menu
 * opens so the card does not fire a request for every rendered card.
 */
export function useAnimeFollow(filmId: () => string | undefined) {
  const authStore = useAuthStore()

  const followed = ref(false)
  const isChecking = ref(false)
  const isToggling = ref(false)
  const isLoading = computed(() => isChecking.value || isToggling.value)

  async function initialize() {
    const id = filmId()
    followed.value = false
    if (!id || isChecking.value) return
    if (!(await authStore.checkLogin().catch(() => false))) return
    isChecking.value = true
    try {
      if (filmId() === id) followed.value = await checkIsLike(id)
    } catch {
      followed.value = false
    } finally {
      isChecking.value = false
    }
  }

  async function toggle() {
    const id = filmId()
    if (!id || isLoading.value) return
    if (!(await authStore.requireLogin())) return
    const next = !followed.value
    isToggling.value = true
    try {
      await AjaxLike(id, next)
      followed.value = next
      Notify.create({
        position: "bottom-right",
        message: next
          ? i18n.global.t("da-them-vao-danh-sach-theo-doi")
          : i18n.global.t("da-xoa-khoi-danh-sach-theo-doi")
      })
    } catch (error) {
      Notify.create({
        position: "bottom-right",
        message: String((error as Error)?.message || error)
      })
    } finally {
      isToggling.value = false
    }
  }

  watch(filmId, () => {
    followed.value = false
  })

  return { followed, isLoading, initialize, toggle }
}

/** Extracts the numeric film id from a card path such as `/phim/name-a123/`. */
export function getFilmId(path: string | undefined) {
  return path
    ?.replace(/[/?#].*$/, "")
    .match(/-a(\d+)$/)?.[1]
}

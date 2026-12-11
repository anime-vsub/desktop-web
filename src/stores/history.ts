import type { Database } from "app/database.d.ts"
import { i18n } from "boot/i18n"
import { del as idbDel, entries as idbEntries, get as idbGet, set as idbSet } from "idb-keyval"
import { defineStore } from "pinia"
import { supabase } from "src/boot/supabase"
import dayjs from "src/logic/dayjs"
import { getRealSeasonId } from "src/logic/getRealSeasonId"
import { addHostUrlImage, removeHostUrlImage } from "src/logic/urlImage"
import { ref } from "vue"

import { useAuthStore } from "./auth"

// Guest (not logged in) watch progress lives in IndexedDB via
// idb-keyval, one entry per season holding the whole chap map:
//   key: `guest-progress-v1:<seasonId>`
//   value: { season, name, poster, seasonName, updatedAt,
//            chaps: { [chapId]: { cur, dur, name, updatedAt } } }
// Logged-in reads/writes keep using Supabase RPCs untouched.
const GUEST_PROGRESS_PREFIX = "guest-progress-v1:"
const GUEST_PROGRESS_MAX_SEASONS = 50
const GUEST_PROGRESS_TTL_MS = 180 * 24 * 60 * 60 * 1000

interface GuestChapProgress {
  cur: number
  dur: number
  name: string
  updatedAt: number
}

interface GuestSeasonProgress {
  season: string
  name: string
  poster: string
  seasonName: string
  updatedAt: number
  chaps: Record<string, GuestChapProgress>
}

function guestProgressKey(season: string): string {
  return GUEST_PROGRESS_PREFIX + getRealSeasonId(season)
}

async function pruneGuestProgress(): Promise<void> {
  try {
    const all = (await idbEntries()).filter(([key]) =>
      typeof key === "string" && key.startsWith(GUEST_PROGRESS_PREFIX)
    ) as Array<[string, GuestSeasonProgress]>
    const now = Date.now()
    const kept: Array<[string, GuestSeasonProgress]> = []
    for (const [key, value] of all) {
      const entry = value as GuestSeasonProgress
      if (!entry || typeof entry !== "object") continue
      if (entry.updatedAt && entry.updatedAt + GUEST_PROGRESS_TTL_MS < now) {
        await idbDel(key)
        continue
      }
      kept.push([key, entry])
    }
    if (kept.length > GUEST_PROGRESS_MAX_SEASONS) {
      kept.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
      for (const [key] of kept.slice(GUEST_PROGRESS_MAX_SEASONS)) {
        await idbDel(key)
      }
    }
  } catch {
    // Best-effort pruning; quota/private-mode failures are fine.
  }
}

async function readGuestSeason(season: string): Promise<GuestSeasonProgress | null> {
  try {
    const entry = (await idbGet(guestProgressKey(season))) as
      | GuestSeasonProgress
      | undefined
    return entry && entry.chaps ? entry : null
  } catch {
    return null
  }
}

async function readAllGuestProgress(): Promise<GuestSeasonProgress[]> {
  try {
    const all = (await idbEntries()).filter(([key]) =>
      typeof key === "string" && key.startsWith(GUEST_PROGRESS_PREFIX)
    )
    return all
      .map(([, value]) => value as GuestSeasonProgress)
      .filter((entry): entry is GuestSeasonProgress =>
        Boolean(entry && typeof entry === "object" && entry.chaps)
      )
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  } catch {
    return []
  }
}

const GMT =
  self.Intl?.DateTimeFormat()?.resolvedOptions()?.timeZone ??
  Math.round(new Date().getTimezoneOffset() / 60)

export const useHistoryStore = defineStore("history", () => {
  const authStore = useAuthStore()

  const last30ItemError = ref<unknown | null>(null)
  const retryLoadLast30Item = ref(0)
  const last30Item = computedAsync(
    async () => {
      // eslint-disable-next-line no-unused-expressions
      retryLoadLast30Item.value
      if (!authStore.uid) {
        const guests = await readAllGuestProgress()
        return guests.slice(0, 30).map((entry) => {
          const last = Object.entries(entry.chaps).sort(
            (a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0)
          )[0]
          return {
            name: entry.name,
            poster: addHostUrlImage(entry.poster),
            season: entry.season,
            season_name: entry.seasonName,
            watch_id: last ? last[0] : "",
            watch_cur: last ? last[1].cur : 0,
            watch_dur: last ? last[1].dur : 0,
            watch_name: last ? last[1].name : "",
            watch_updated_at: new Date(entry.updatedAt || Date.now()).toISOString(),
            created_at: new Date(entry.updatedAt || Date.now()).toISOString()
          }
        })
      }

      const { data } = await supabase
        .rpc("query_history", {
          user_uid: authStore.uid,
          page: 1,
          size: 30
        })
        .throwOnError()

      return (
        data?.map((item) => {
          item.poster = addHostUrlImage(item.poster)
          return item
        }) ?? EMPTY_ARRAY
      )
    },
    undefined,
    {
      lazy: true,
      shallow: true,
      onError(err) {
        last30ItemError.value = err
      }
    }
  )

  const refreshLast30Item = () => retryLoadLast30Item.value++

  async function loadMoreAfter(page: number) {
    if (!authStore.uid)
      throw new Error(
        i18n.global.t("errors.require_login_to", [
          i18n.global.t("xem-lich-su-gan-day")
        ])
      )

    const { data } = await supabase
      .rpc("query_history", {
        user_uid: authStore.uid,
        page,
        size: 30
      })
      .throwOnError()

    return (
      data?.map((item) => {
        item.poster = addHostUrlImage(item.poster)
        return {
          ...item,
          timestamp: dayjs(item.created_at)
        }
      }) ?? []
    )
  }

  // async function createSeason(
  //   seasonId: string,
  //   info: Database["public"]["Tables"]["history"]["Insert"]
  // ): Promise<void> {
  //   if (!authStore.uid)
  //     throw new Error(
  //       i18n.global.t("errors.require_login_to", [
  //         i18n.global.t("luu-tien-trinh-xem-season-moi")
  //       ])
  //     )

  //   await supabase
  //     .rpc("add_history", {
  //       user_uid: authStore.uid,
  //       ...info,
  //       season: getRealSeasonId(seasonId),
  //       poster: removeHostUrlImage(info.poster)
  //     })
  //     .throwOnError()
  // }

  // children /chaps/:chap
  async function getProgressChaps(season: string) {
    if (!authStore.uid) {
      const guest = await readGuestSeason(season)
      if (!guest) return []
      return Object.entries(guest.chaps).map(([chapId, progress]) => ({
        chap_id: chapId,
        cur: progress.cur,
        dur: progress.dur
      }))
    }

    const { data } = await supabase
      .rpc("get_watch_progress", {
        user_uid: authStore.uid,
        season_id: getRealSeasonId(season)
      })
      .throwOnError()

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    return data!
  }
  async function getProgressChap(season: string, chap: string) {
    if (!authStore.uid) {
      const guest = await readGuestSeason(season)
      const progress = guest?.chaps?.[chap]
      return progress ? { cur: progress.cur, dur: progress.dur } : null
    }

    const { data } = await supabase
      .rpc("get_single_progress", {
        user_uid: authStore.uid,
        season_id: getRealSeasonId(season),
        p_chap_id: chap
      })
      .single()
      .throwOnError()

    return data
  }

  async function setProgressChap(
    season: string,
    chap: string,
    info: Omit<Database["public"]["Tables"]["history"]["Insert"], "user_id">,
    watchProgress: Pick<
      Database["public"]["Tables"]["chaps"]["Insert"],
      "cur" | "dur" | "name"
    >
  ) {
    if (!authStore.uid) {
      const now = Date.now()
      const existing = (await readGuestSeason(info.season)) ?? {
        season: getRealSeasonId(info.season),
        name: info.name,
        poster: removeHostUrlImage(info.poster),
        seasonName: info.season_name,
        updatedAt: now,
        chaps: {}
      }
      existing.name = info.name
      existing.poster = removeHostUrlImage(info.poster)
      existing.seasonName = info.season_name
      existing.updatedAt = now
      existing.chaps[chap] = {
        cur: watchProgress.cur,
        dur: watchProgress.dur,
        name: watchProgress.name,
        updatedAt: now
      }
      await idbSet(guestProgressKey(info.season), existing)
      void pruneGuestProgress()
      return
    }

    await supabase
      .rpc("set_single_progress", {
        user_uid: authStore.uid,
        p_name: info.name,
        p_poster: removeHostUrlImage(info.poster),
        season_id: getRealSeasonId(info.season),
        p_season_name: info.season_name,

        e_cur: watchProgress.cur,
        e_dur: watchProgress.dur,
        e_name: watchProgress.name,
        e_chap: chap,
        gmt: GMT
      })
      .throwOnError()
  }

  async function getLastEpOfSeason(season: string): Promise<null | string> {
    if (!authStore.uid) {
      const guest = await readGuestSeason(season)
      if (!guest) return null
      let lastChap: string | null = null
      let lastAt = -1
      for (const [chapId, progress] of Object.entries(guest.chaps)) {
        if (progress.updatedAt > lastAt) {
          lastAt = progress.updatedAt
          lastChap = chapId
        }
      }
      return lastChap
    }

    const { data } = await supabase
      .rpc("get_last_chap", {
        user_uid: authStore.uid,
        season_id: getRealSeasonId(season)
      })
      .single()
      .throwOnError()

    return data?.chap_id ?? null
  }

  return {
    last30Item,
    last30ItemError,
    loadMoreAfter,

    refreshLast30Item,

    // createSeason,

    getProgressChaps,
    getProgressChap,
    setProgressChap,

    getLastEpOfSeason
  }
})

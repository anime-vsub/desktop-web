<template>
  <header class="fixed top-0 bg-dark-page bg-dark-page z-1000 w-full">
    <q-item
      clickable
      @click="authStore.user ? gotoEditProfile() : openLoginTab()"
    >
      <q-item-section avatar>
        <q-avatar size="55px">
          <img
            v-if="authStore.user?.avatar"
            :src="forceHttp2(authStore.user.avatar)"
            referrerpolicy="no-referrer"
          />
          <Icon
            v-else
            icon="fluent:person-circle-20-filled"
            width="55"
            height="55"
          />
        </q-avatar>
      </q-item-section>
      <q-item-section>
        <template v-if="authStore.user">
          <q-item-label class="text-subtitle1 text-weight-normal">{{
            authStore.user.name
          }}</q-item-label>
          <q-item-label caption class="text-grey">{{
            authStore.user.username
          }}</q-item-label>
        </template>
        <q-item-label v-else class="text-subtitle1 text-weight-normal">{{
          t("dang-nhap-dang-ky")
        }}</q-item-label>
      </q-item-section>
      <q-item-section side>
        <div class="flex items-center flex-nowrap">

          <Icon
            v-if="authStore.user"
            icon="fluent:chevron-right-24-regular"
            width="25"
            height="25"
          />
        </div>
      </q-item-section>
    </q-item>
  </header>

  <div class="pt-[72px]">
    <div class="mt-4">
      <router-link
        class="text-subtitle1 text-weight-normal px-4 py-1 relative flex items-center justify-between"
        to="/tai-khoan/history"
      >
        {{ t("lich-su") }}

        <Icon
          icon="fluent:chevron-right-24-regular"
          class="text-grey"
          width="18"
          height="18"
        />
      </router-link>
      <div
        v-if="historyStore.last30Item === null"
        class="h-[146px] mx-4 overflow-x-hidden whitespace-nowrap"
      >
        <q-card
          v-for="item in 12"
          :key="item"
          class="bg-transparent inline-block history-item mr-2"
          style="white-space: initial"
        >
          <q-responsive :ratio="1920 / 1080" class="!rounded-[4px]">
            <q-skeleton type="rect" class="absolute w-full h-full" />
          </q-responsive>

          <q-skeleton type="text" width="100%" class="line-clamp-2 mt-1" />
          <q-skeleton type="text" width="40%" />
        </q-card>
      </div>
      <div
        v-else-if="!historyStore.last30ItemError"
        class="mx-4 overflow-x-auto whitespace-nowrap"
      >
        <q-card
          v-for="(item, index) in historyStore.last30Item"
          :key="index"
          class="bg-transparent inline-block history-item mr-2"
          style="white-space: initial"
          @click="
            router.push(
              `/phim/${item.season}/${parseChapName(
                item.watch_name
              )}-${item.watch_id}`
            )
          "
        >
          <q-img-custom
            no-spinner
            :src="forceHttp2(item.poster)"
            referrerpolicy="no-referrer"
            :ratio="1920 / 1080"
            class="!rounded-[4px]"
          >
            <BottomBlur class="px-0 h-[40%]">
              <div
                class="absolute bottom-0 left-0 z-10 w-full min-h-0 !py-0 !px-0"
              >
                <q-linear-progress
                  :value="item.watch_cur / item.watch_dur"
                  rounded
                  color="main"
                  class="!h-[3px]"
                />
              </div>
            </BottomBlur>
            <span
              class="absolute text-white z-10 text-[12px] bottom-2 right-2"
              >{{ parseTime(item.watch_cur) }}</span
            >
          </q-img-custom>

          <span class="line-clamp-2 min-h-10 mt-1">{{ item.name }}</span>
          <div class="text-grey">
            <template v-if="item.season_name"
              >{{ item.season_name }} tập
            </template>
            <template v-else>Tập</template>
            {{ item.watch_name }}
          </div>
        </q-card>
      </div>
      <ScreenError
        v-else
        no-image
        class="h-[146px] px-4"
        @click:retry="historyStore.refreshLast30Item"
        :error="historyStore.last30ItemError"
      />
    </div>

    <div class="mt-4">
      <router-link
        class="text-subtitle1 text-weight-normal px-4 py-1 relative flex items-center justify-between"
        to="/tai-khoan/follow"
      >
        {{ t("theo-doi") }}

        <Icon
          icon="fluent:chevron-right-24-regular"
          class="text-grey"
          width="18"
          height="18"
        />
      </router-link>
      <div
        v-if="loadingFavorites"
        class="mx-4 overflow-x-hidden whitespace-nowrap"
      >
        <SkeletonCard
          v-for="item in 20"
          :key="item"
          class="inline-block card-wrap"
        />
      </div>
      <div
        v-else-if="!errorFavorites"
        class="mx-4 overflow-x-auto whitespace-nowrap"
      >
        <Card
          v-for="item in favorites?.items"
          :key="item.name"
          :data="item"
          class="inline-block card-wrap"
        />
        <!-- {{ favorites.items }} -->
      </div>
      <ScreenError
        v-else
        no-image
        class="h-[203px] px-4"
        @click:retry="runFavorites"
        :error="errorFavorites"
      />
    </div>

    <q-list class="mt-4">
      <q-item clickable v-ripple to="/tai-khoan/settings">
        <q-item-section avatar>
          <Icon icon="fluent:settings-24-regular" width="25" height="25" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t("cai-dat") }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item
        clickable
        v-ripple
        href="mailto:ogmo2r3q@duck.com?subject=Phản hồi ứng dụng web AnimeVsub"
      >
        <q-item-section avatar>
          <Icon
            icon="fluent:person-feedback-24-regular"
            width="22"
            height="22"
          />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t("phan-hoi") }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item clickable v-ripple to="/tai-khoan/about">
        <q-item-section avatar>
          <Icon icon="fluent:info-24-regular" width="25" height="25" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t("gioi-thieu") }}</q-item-label>
        </q-item-section>
      </q-item>
    </q-list>
  </div>

</template>

<script lang="ts" setup>
import { Icon } from "@iconify/vue"
import BottomBlur from "components/BottomBlur.vue"
import Card from "components/Card.vue"
import QImgCustom from "components/QImgCustom"
import ScreenError from "components/ScreenError.vue"
import SkeletonCard from "components/SkeletonCard.vue"
import { TuPhim } from "src/apis/runs/tu-phim"
import { forceHttp2 } from "src/logic/forceHttp2"
import { openLoginTab } from "src/logic/open-login-tab"
import { parseChapName } from "src/logic/parseChapName"
import { parseTime } from "src/logic/parseTime"
import { useAuthStore } from "stores/auth"
import { useHistoryStore } from "stores/history"
import { watch } from "vue"
import { useI18n } from "vue-i18n"
import { useRequest } from "vue-request"
import { useRouter } from "vue-router"
// import QrScanner from "qr-scanner"

const { t } = useI18n()
const authStore = useAuthStore()
const historyStore = useHistoryStore()

const router = useRouter()

function gotoEditProfile() {
  router.push("/tai-khoan/edit-profile")
}


// ========== favorite =========
const {
  data: favorites,
  loading: loadingFavorites,
  run: runFavorites,
  error: errorFavorites
  // refreshAsync: refreshFavorites,
} = useRequest(() => TuPhim(1), { manual: true })

watch(
  () => authStore.isLogged,
  (isLogged) => {
    if (isLogged) {
      runFavorites()
    } else {
      favorites.value = undefined
      loadingFavorites.value = false
      errorFavorites.value = undefined
    }
  }
)
if (authStore.isLogged) {
  runFavorites()
}

// async function refresh(done: () => void) {
//   if (authStore.isLogged)
//     await Promise.all([refreshHistories(), refreshFavorites()])
//   done()
// }


</script>

<style lang="scss" scoped>
.card-wrap {
  $offset: 0.1;
  display: inline-block;
  white-space: initial;

  width: 280px;
  // class="col-4 col-lg-3 col-xl-2 px-[5px] py-2"
  max-width: calc((100% - 16px) / #{3 + $offset});
  margin-right: 8px;

  @media (min-width: $breakpoint-lg-min) {
    max-width: calc((100% - 48px) / #{4 + $offset});
    margin-right: 24px;
  }

  @media (min-width: $breakpoint-xl-min) {
    max-width: calc((100% - 80px) / #{6 + $offset});
    margin-right: 40px;
  }
}

.history-item {
  width: 30%;
  max-width: 230px;
  min-width: 140px;

  @media (min-width: $breakpoint-md-min) {
    width: 23%;
  }

  @media (min-width: $breakpoint-lg-min) {
    width: 19%;
  }

  @media (min-width: $breakpoint-xl-min) {
    width: 13%;
  }
}
</style>

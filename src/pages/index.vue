<script setup lang="ts">
import type { Component } from 'vue'

import { api } from '@/api/client'
import { useToast } from '@/composables/useToast'
import { resetDb } from '@/mocks/db'
import { SIMULATE_KEY, type SimulateMode } from '@/mocks/simulate'
import { useProductsStore } from '@/stores/products'
import { dateLabel } from '@/utils/format'
import { today } from '@/utils/stats'
import IconChart from '~icons/tabler/chart-bar'
import IconFish from '~icons/tabler/fish'
import IconNotes from '~icons/tabler/notes'
import IconPackages from '~icons/tabler/packages'
import IconRoute from '~icons/tabler/route'
import IconUsers from '~icons/tabler/users'

const date = today()
const todayCount = ref<number | null>(null)

onMounted(async () => {
  try {
    todayCount.value = (await api.orders.list(date)).length
  } catch {
    todayCount.value = null
  }
})

interface Entry {
  to: string
  title: string
  desc: string
  icon: Component
  primary?: boolean
}

const entries: Entry[] = [
  { to: '/record', title: '紀錄訂單', desc: '照平常的寫法打字', icon: IconNotes, primary: true },
  { to: '/stats', title: '每天統計', desc: '備料總數、送貨清單', icon: IconChart },
  { to: '/inventory', title: '庫存管理', desc: '進貨、盤點、夠不夠', icon: IconPackages },
  { to: '/customers', title: '客戶管理', desc: '電話、地點、時間', icon: IconUsers },
  { to: '/products', title: '商品管理', desc: '品名與常用寫法', icon: IconFish },
]

/* ---- 示範工具：模擬網路狀況，用來展示錯誤處理 ---- */
const mode = useLocalStorage<SimulateMode>(SIMULATE_KEY, 'normal')
const { show } = useToast()
const products = useProductsStore()

const reset = () => {
  if (!confirm('要把所有資料重設成示範資料嗎？')) return
  resetDb()
  products.loaded = false
  show('已重設為示範資料', 'success')
  todayCount.value = null
  api.orders
    .list(date)
    .then((list) => (todayCount.value = list.length))
    .catch(() => {})
}
</script>

<template>
  <AppPage title="快記單" :back="false">
    <p class="mb-4 text-muted">
      {{ dateLabel(date) }}
      <template v-if="todayCount !== null"
        >・今天已記 <strong class="text-ink">{{ todayCount }}</strong> 筆</template
      >
    </p>

    <nav class="grid grid-cols-2 gap-3" aria-label="主選單">
      <RouterLink
        v-for="e in entries"
        :key="e.to"
        :to="e.to"
        class="flex min-h-36 flex-col justify-between rounded-2xl border p-4 transition active:scale-[0.98]"
        :class="
          e.primary
            ? 'col-span-2 min-h-32 border-sea-600 bg-sea-600 text-white hover:bg-sea-700'
            : 'border-line bg-card hover:border-sea-500'
        "
      >
        <component :is="e.icon" class="size-9" :class="e.primary ? 'text-white' : 'text-sea-600'" />
        <span>
          <span class="block text-xl font-bold">{{ e.title }}</span>
          <span class="block text-sm" :class="e.primary ? 'text-white/85' : 'text-muted'">{{ e.desc }}</span>
        </span>
      </RouterLink>

      <div
        class="col-span-2 flex items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-4 text-muted"
        aria-disabled="true"
      >
        <IconRoute class="size-7" />
        <span class="flex-1">
          <span class="block font-semibold">路線規劃</span>
          <span class="block text-sm">下一版再做，目前請用「每天統計 → 送貨清單」依時間排序</span>
        </span>
      </div>
    </nav>

    <details class="mt-10 rounded-2xl border border-line bg-card/60 px-4 py-3 text-sm text-muted">
      <summary class="cursor-pointer font-medium">示範工具（模擬網路狀況）</summary>
      <p class="mt-2">本示範沒有真正的後端，API 由 Mock Service Worker 模擬。可以切換狀況來看錯誤處理。</p>
      <fieldset class="mt-3 flex flex-wrap gap-2">
        <legend class="sr-only">網路狀況</legend>
        <label
          v-for="opt in [
            { value: 'normal', label: '正常' },
            { value: 'slow', label: '很慢（2 秒）' },
            { value: 'error', label: '儲存失敗' },
          ]"
          :key="opt.value"
          class="chip cursor-pointer border"
          :class="mode === opt.value ? 'border-sea-600 bg-sea-50 text-sea-700' : 'border-line'"
        >
          <input v-model="mode" type="radio" name="simulate" :value="opt.value" class="sr-only" />
          {{ opt.label }}
        </label>
      </fieldset>
      <button type="button" class="btn btn-ghost mt-3 min-h-10 text-sm" @click="reset">
        <i-tabler-database class="size-4" />
        重設示範資料
      </button>
    </details>
  </AppPage>
</template>

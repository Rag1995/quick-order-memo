<script setup lang="ts">
import { api } from '@/api/client'
import { errorMessage } from '@/composables/useAsync'
import { useResolveProduct } from '@/composables/useResolveProduct'
import { useToast } from '@/composables/useToast'
import { useCustomersStore } from '@/stores/customers'
import { useProductsStore } from '@/stores/products'
import type { Order, StatLine } from '@/types'
import { dateLabel, itemLabel, shiftDate } from '@/utils/format'
import { extractTime, formatQty, PLAIN_OPTION, sortByDeliveryTime, today } from '@/utils/stats'

const products = useProductsStore()
const customers = useCustomersStore()
const picker = useResolveProduct()
const { show } = useToast()

const route = useRoute()
const queryText = (v: unknown) => (typeof v === 'string' ? v : '')

const date = ref(/^\d{4}-\d{2}-\d{2}$/.test(queryText(route.query.date)) ? queryText(route.query.date) : today())
const tab = useSessionStorage<'prep' | 'delivery'>('qom:stats-tab', 'prep')
if (route.query.tab === 'delivery' || route.query.tab === 'prep') tab.value = route.query.tab

/** 從庫存頁的異動紀錄點進來時，標出是哪一張訂單 */
const highlightId = ref(queryText(route.query.order))

const loading = ref(false)
const error = ref<string | null>(null)
const lines = ref<StatLine[]>([])
const orders = ref<Order[]>([])

const load = async () => {
  loading.value = true
  error.value = null
  try {
    const [stats, list] = await Promise.all([api.stats.daily(date.value), api.orders.list(date.value)])
    lines.value = stats.lines
    orders.value = list
    if (highlightId.value) {
      await nextTick()
      document.getElementById(`order-${highlightId.value}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  products.load()
  customers.load()
})
watch(date, load, { immediate: true })

const matched = computed(() => lines.value.filter((l) => l.productId))
const unmatched = computed(() => lines.value.filter((l) => !l.productId))
/** 同一商品出現多種單位時提醒，例如蛤蜊有「元」也有「斤」 */
const mixedUnits = computed(() => {
  const count = new Map<string, number>()
  for (const l of matched.value) count.set(l.productId!, (count.get(l.productId!) ?? 0) + 1)
  return new Set([...count].filter(([, n]) => n > 1).map(([id]) => id))
})

const delivery = computed(() => sortByDeliveryTime(orders.value))
const doneCount = computed(() => orders.value.filter((o) => o.status === 'done').length)

const timeLabel = (note: string) => {
  const t = extractTime(note)
  if (t === null) return '未指定'
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

const locationOf = (order: Order) => {
  return customers.items.find((c) => c.id === order.customerId)?.location ?? ''
}

const resolve = async (rawName: string) => {
  const product = await picker.ask(rawName)
  if (!product) return
  try {
    const { updated } = await api.orders.relink(rawName, product.id)
    show(`已把 ${updated} 筆「${rawName}」對應到 ${product.name}`, 'success')
    await load()
  } catch (e) {
    show(errorMessage(e), 'error')
  }
}

const busyId = ref<string | null>(null)

const toggleDone = async (order: Order) => {
  busyId.value = order.id
  try {
    const { stockChanges, ...next } = await api.orders.update(order.id, {
      status: order.status === 'done' ? 'pending' : 'done',
    })
    Object.assign(order, next)
    // 直接告訴使用者這次動了哪些庫存，不用切到庫存頁才知道
    const detail = stockChanges.map((c) => `${c.name} ${c.qty > 0 ? '+' : '−'}${formatQty(Math.abs(c.qty))}${c.unit}`)
    if (next.status === 'done') {
      show(
        detail.length ? `已送達，扣庫存：${detail.join('、')}` : '已送達（這張單沒有要扣庫存的品項）',
        'success',
        4000,
      )
    } else {
      show(detail.length ? `已取消送達，加回庫存：${detail.join('、')}` : '已取消送達', 'success', 4000)
    }
  } catch (e) {
    show(errorMessage(e), 'error')
  } finally {
    busyId.value = null
  }
}

const remove = async (order: Order) => {
  if (!confirm(`刪除「${order.customerName || '未填客人'}」這筆訂單？`)) return
  busyId.value = order.id
  try {
    await api.orders.remove(order.id)
    show('已刪除', 'success')
    await load()
  } catch (e) {
    show(errorMessage(e), 'error')
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <AppPage title="每天統計">
    <div class="mb-4 flex items-center gap-2">
      <button type="button" class="btn btn-ghost px-3" aria-label="前一天" @click="date = shiftDate(date, -1)">
        <i-tabler-chevron-left class="size-5" />
      </button>
      <label class="relative flex-1">
        <span class="sr-only">選擇日期</span>
        <input v-model="date" type="date" class="field text-center font-semibold" />
      </label>
      <button type="button" class="btn btn-ghost px-3" aria-label="後一天" @click="date = shiftDate(date, 1)">
        <i-tabler-chevron-right class="size-5" />
      </button>
    </div>

    <div class="mb-4 grid grid-cols-2 rounded-xl bg-line/60 p-1" role="tablist">
      <button
        v-for="t in [
          { key: 'prep', label: '備料總數' },
          { key: 'delivery', label: '送貨清單' },
        ] as const"
        :key="t.key"
        type="button"
        role="tab"
        :aria-selected="tab === t.key"
        class="min-h-11 rounded-lg font-semibold transition"
        :class="tab === t.key ? 'bg-card text-ink shadow-sm' : 'text-muted'"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <StateView
      :loading="loading"
      :error="error"
      :empty="!orders.length"
      :empty-text="`${dateLabel(date)} 沒有訂單`"
      @retry="load"
    >
      <template #empty-action>
        <RouterLink to="/record" class="btn btn-primary">
          <i-tabler-notes class="size-5" />
          去記一筆訂單
        </RouterLink>
      </template>

      <!-- 備料總數 -->
      <div v-if="tab === 'prep'" class="space-y-3">
        <p class="text-sm text-muted">{{ dateLabel(date) }}・共 {{ orders.length }} 張單</p>

        <section v-if="unmatched.length" class="rounded-2xl border border-warn-200 bg-warn-50 p-4">
          <h2 class="mb-1 flex items-center gap-1.5 font-bold text-warn-700">
            <i-tabler-alert-triangle class="size-5" />
            {{ unmatched.length }} 種寫法還沒對應商品
          </h2>
          <p class="mb-3 text-sm text-warn-700">沒對應的品項不會算進商品總數，請確認是哪個商品。</p>
          <ul class="space-y-2">
            <li
              v-for="l in unmatched"
              :key="`${l.name}|${l.unit}`"
              class="flex items-center gap-3 rounded-xl bg-card px-3 py-2"
            >
              <span class="flex-1">
                <strong>{{ l.name }}</strong>
                <span class="ml-1 text-muted">{{ formatQty(l.total) }}{{ l.unit }}・{{ l.orderCount }} 張單</span>
              </span>
              <button type="button" class="btn btn-ghost min-h-10 px-3 text-sm" @click="resolve(l.name)">
                對應商品
              </button>
            </li>
          </ul>
        </section>

        <ul class="space-y-2">
          <li v-for="l in matched" :key="`${l.productId}|${l.unit}`" class="card p-4">
            <div class="flex items-baseline gap-2">
              <h3 class="flex-1 text-lg font-bold">{{ l.name }}</h3>
              <p class="text-2xl font-bold text-sea-700 tabular-nums">
                {{ formatQty(l.total) }}<span class="ml-0.5 text-base font-medium">{{ l.unit }}</span>
              </p>
            </div>
            <div class="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
              <span
                v-for="(qty, opt) in l.breakdown"
                :key="opt"
                class="chip"
                :class="opt === PLAIN_OPTION ? 'bg-paper text-muted' : 'bg-sea-50 text-sea-700'"
              >
                {{ opt }} {{ formatQty(qty) }}
              </span>
              <span class="ml-auto text-xs text-muted">{{ l.orderCount }} 張單</span>
            </div>
            <p v-if="mixedUnits.has(l.productId!)" class="mt-2 text-xs text-warn-700">
              這個商品有不同單位的訂單，已分開統計，沒有合併
            </p>
          </li>
        </ul>
      </div>

      <!-- 送貨清單 -->
      <div v-else class="space-y-3">
        <p class="flex items-start gap-2 rounded-xl bg-sea-50 px-3 py-2 text-sm text-sea-700">
          <i-tabler-info-circle class="mt-0.5 size-4 shrink-0" />
          <span>
            打勾＝已送達，會<strong>自動從庫存扣掉</strong>這張單的品項；按錯再按一次就會取消並加回。
            <RouterLink to="/inventory" class="font-medium underline">看庫存</RouterLink>
          </span>
        </p>
        <p class="text-sm text-muted">依備註裡的時間排序・已完成 {{ doneCount }}/{{ orders.length }}</p>
        <ul class="space-y-2">
          <li
            v-for="o in delivery"
            :id="`order-${o.id}`"
            :key="o.id"
            class="card flex gap-3 p-4 transition"
            :class="{ 'opacity-55': o.status === 'done', 'ring-3 ring-sea-500': o.id === highlightId }"
          >
            <button
              type="button"
              class="flex size-11 shrink-0 items-center justify-center rounded-full border-2 transition"
              :class="
                o.status === 'done'
                  ? 'border-ok-600 bg-ok-600 text-white'
                  : 'border-line text-transparent hover:border-sea-500'
              "
              :aria-label="o.status === 'done' ? '標記為未完成' : '標記為已送達'"
              :aria-pressed="o.status === 'done'"
              :disabled="busyId === o.id"
              @click="toggleDone(o)"
            >
              <i-tabler-check class="size-6" />
            </button>
            <div class="min-w-0 flex-1">
              <p class="flex flex-wrap items-center gap-2">
                <span class="chip bg-ink px-2 py-0.5 text-xs font-semibold text-white">
                  <i-tabler-clock class="size-3.5" />
                  {{ timeLabel(o.note) }}
                </span>
                <strong :class="{ 'line-through': o.status === 'done' }">{{ o.customerName || '（未填客人）' }}</strong>
              </p>
              <p class="mt-1">{{ o.items.map((i) => itemLabel(i, products.byId)).join('、') }}</p>
              <p v-if="o.note || locationOf(o)" class="mt-1 flex items-start gap-1 text-sm text-muted">
                <i-tabler-map-pin class="mt-0.5 size-4 shrink-0" />
                {{ [locationOf(o), o.note].filter(Boolean).join('・') }}
              </p>
            </div>
            <button
              type="button"
              class="flex size-10 shrink-0 items-center justify-center self-start rounded-xl text-muted hover:bg-danger-50 hover:text-danger-600"
              aria-label="刪除訂單"
              :disabled="busyId === o.id"
              @click="remove(o)"
            >
              <i-tabler-trash class="size-5" />
            </button>
          </li>
        </ul>
      </div>
    </StateView>

    <ProductPicker
      :open="picker.open.value"
      :raw-name="picker.rawName.value"
      :products="products.items"
      :busy="picker.busy.value"
      @close="picker.cancel"
      @pick="picker.onPick"
      @create="picker.onCreate"
    />
  </AppPage>
</template>

<script setup lang="ts">
import { api } from '@/api/client'
import { errorMessage } from '@/composables/useAsync'
import { useToast } from '@/composables/useToast'
import { useProductsStore } from '@/stores/products'
import type { InventoryLine, MovementType, StockMovement } from '@/types'
import { dateLabel, shiftDate } from '@/utils/format'
import { formatQty, today } from '@/utils/stats'

const products = useProductsStore()
const { show } = useToast()
const router = useRouter()

const date = ref(today())
const onlyShort = useSessionStorage('qom:inventory-only-short', false)

const loading = ref(false)
const error = ref<string | null>(null)
const lines = ref<InventoryLine[]>([])

const load = async () => {
  loading.value = true
  error.value = null
  try {
    lines.value = await api.stock.inventory(date.value)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}

watch(date, load, { immediate: true })

const tracked = computed(() => lines.value.filter((l) => l.tracked))
const untracked = computed(() => lines.value.filter((l) => !l.tracked))
const shortCount = computed(() => tracked.value.filter((l) => l.remaining < 0).length)
const visible = computed(() => (onlyShort.value ? tracked.value.filter((l) => l.remaining < 0) : tracked.value))

/* ---------------- 進貨／盤點／紀錄 對話框 ---------------- */

type Mode = 'in' | 'adjust' | 'history'

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const qtyInput = useTemplateRef<HTMLInputElement>('qtyInput')
const mode = ref<Mode>('in')
const current = ref<InventoryLine | null>(null)
// type="number" 的 v-model 會自動轉成數字，清空時又變回空字串，所以兩種都要處理
const qty = ref<string | number>('')
const note = ref('')
const saving = ref(false)
const formError = ref<string | null>(null)
const movements = ref<StockMovement[]>([])
const movementsLoading = ref(false)

const MODE_TITLE: Record<Mode, string> = { in: '進貨', adjust: '盤點', history: '異動紀錄' }

const open = async (line: InventoryLine, next: Mode) => {
  current.value = line
  mode.value = next
  qty.value = next === 'adjust' ? formatQty(line.stock) : ''
  note.value = ''
  formError.value = null
  dialog.value?.showModal()
  if (next !== 'history') {
    await nextTick()
    qtyInput.value?.focus()
    qtyInput.value?.select()
  }
  movementsLoading.value = true
  movements.value = []
  try {
    movements.value = await api.stock.movements(line.productId)
  } catch {
    movements.value = []
  } finally {
    movementsLoading.value = false
  }
}

const close = () => dialog.value?.close()

const addQuick = (n: number) => {
  qty.value = formatQty((Number(qty.value) || 0) + n)
}

const qtyText = computed(() => String(qty.value ?? '').trim())
const parsedQty = computed(() => Number(qtyText.value))
const preview = computed(() => {
  if (!current.value || qtyText.value === '' || !Number.isFinite(parsedQty.value)) return null
  return mode.value === 'in' ? current.value.stock + parsedQty.value : parsedQty.value
})

const validate = (): string | null => {
  if (qtyText.value === '' || !Number.isFinite(parsedQty.value)) return '請輸入數量'
  if (parsedQty.value < 0) return '數量不能是負數'
  if (mode.value === 'in' && parsedQty.value === 0) return '進貨數量必須大於 0'
  if (parsedQty.value > 99999) return '數量太大'
  return null
}

const submit = async () => {
  if (!current.value || mode.value === 'history') return
  formError.value = validate()
  if (formError.value) return
  saving.value = true
  try {
    const { product } = await api.stock.change(current.value.productId, {
      type: mode.value,
      qty: parsedQty.value,
      note: note.value.trim(),
    })
    show(`${product.name} 現有 ${formatQty(product.stock)}${product.defaultUnit}`, 'success')
    close()
    await load()
  } catch (e) {
    // 失敗時保留輸入，讓使用者直接重試
    formError.value = errorMessage(e)
  } finally {
    saving.value = false
  }
}

const MOVEMENT_LABEL: Record<MovementType, string> = { in: '進貨', adjust: '盤點', out: '出貨', return: '取消出貨' }

const timeLabel = (iso: string) => {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 異動紀錄 → 對應的那張訂單（送貨清單裡會標出來） */
const openOrder = async (orderId: string) => {
  try {
    const order = await api.orders.get(orderId)
    close()
    await router.push({ path: '/stats', query: { tab: 'delivery', date: order.date, order: order.id } })
  } catch (e) {
    show(errorMessage(e), 'error')
  }
}

/* 「怎麼算？」說明 */
const helpDialog = useTemplateRef<HTMLDialogElement>('helpDialog')

const signed = (n: number) => (n > 0 ? `+${formatQty(n)}` : formatQty(n))

onMounted(() => products.load())
</script>

<template>
  <AppPage title="庫存管理">
    <template #actions>
      <button
        type="button"
        class="flex size-11 items-center justify-center rounded-xl text-sea-600 hover:bg-sea-50"
        aria-label="庫存怎麼算"
        @click="helpDialog?.showModal()"
      >
        <i-tabler-help-circle class="size-6" />
      </button>
    </template>

    <div class="mb-4 flex items-center gap-2">
      <button type="button" class="btn btn-ghost px-3" aria-label="前一天" @click="date = shiftDate(date, -1)">
        <i-tabler-chevron-left class="size-5" />
      </button>
      <label class="flex-1">
        <span class="sr-only">選擇日期</span>
        <input v-model="date" type="date" class="field text-center font-semibold" />
      </label>
      <button type="button" class="btn btn-ghost px-3" aria-label="後一天" @click="date = shiftDate(date, 1)">
        <i-tabler-chevron-right class="size-5" />
      </button>
    </div>

    <StateView :loading="loading && !lines.length" :error="error" @retry="load">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <p
          v-if="shortCount"
          class="flex flex-1 items-center gap-1.5 rounded-xl bg-danger-50 px-3 py-2 font-semibold text-danger-600"
          role="status"
        >
          <i-tabler-alert-circle class="size-5" />
          {{ shortCount }} 項不夠今天的訂單
        </p>
        <p v-else class="flex flex-1 items-center gap-1.5 rounded-xl bg-ok-50 px-3 py-2 font-semibold text-ok-600">
          <i-tabler-circle-check class="size-5" />
          庫存夠 {{ dateLabel(date) }} 的訂單
        </p>
        <label class="chip cursor-pointer border border-line bg-card">
          <input v-model="onlyShort" type="checkbox" class="size-4 accent-sea-600" />
          只看不夠的
        </label>
      </div>

      <p class="mb-3 flex items-start gap-2 rounded-xl bg-sea-50 px-3 py-2 text-sm text-sea-700">
        <i-tabler-info-circle class="mt-0.5 size-4 shrink-0" />
        <span>
          剩下的量＝現有 − 待出。「待出」是還沒送的訂單，在送貨清單打勾送達後才會從現有扣掉。
          <button type="button" class="font-medium underline" @click="helpDialog?.showModal()">怎麼算？</button>
        </span>
      </p>

      <ul class="space-y-2">
        <li
          v-for="l in visible"
          :key="l.productId"
          class="card p-4"
          :class="{ 'border-danger-600/40 bg-danger-50/40': l.remaining < 0 }"
        >
          <div class="flex items-start gap-2">
            <div class="min-w-0 flex-1">
              <h3 class="text-lg font-bold">{{ l.name }}</h3>
              <p class="text-sm text-muted tabular-nums">
                現有 {{ formatQty(l.stock) }}{{ l.unit }}・<RouterLink
                  v-if="l.pending"
                  :to="{ path: '/stats', query: { tab: 'delivery', date } }"
                  class="text-sea-600 underline underline-offset-2"
                  >待出 {{ formatQty(l.pending) }}{{ l.unit }}</RouterLink
                ><span v-else>待出 0{{ l.unit }}</span>
              </p>
            </div>
            <p v-if="l.remaining < 0" class="text-right font-bold text-danger-600">
              <span class="block text-xs font-semibold">不夠</span>
              <span class="text-2xl tabular-nums">{{ formatQty(-l.remaining) }}</span>
              <span class="ml-0.5">{{ l.unit }}</span>
            </p>
            <p v-else class="text-right font-bold text-sea-700">
              <span class="block text-xs font-semibold text-muted">剩</span>
              <span class="text-2xl tabular-nums">{{ formatQty(l.remaining) }}</span>
              <span class="ml-0.5">{{ l.unit }}</span>
            </p>
          </div>
          <p v-if="l.unconvertible" class="mt-1 text-xs text-warn-700">
            另有 {{ l.unconvertible }} 筆訂單的單位不是「{{ l.unit }}」，無法換算，沒有算進待出
          </p>
          <div class="mt-3 flex gap-2">
            <button type="button" class="btn btn-primary min-h-11 flex-1" @click="open(l, 'in')">
              <i-tabler-plus class="size-5" />
              進貨
            </button>
            <button type="button" class="btn btn-ghost min-h-11 flex-1" @click="open(l, 'adjust')">
              <i-tabler-adjustments class="size-5" />
              盤點
            </button>
            <button type="button" class="btn btn-ghost min-h-11 px-3" aria-label="異動紀錄" @click="open(l, 'history')">
              <i-tabler-history class="size-5" />
            </button>
          </div>
        </li>
      </ul>

      <p v-if="onlyShort && !visible.length" class="py-8 text-center text-muted">沒有不夠的商品</p>

      <details
        v-if="untracked.length"
        class="mt-6 rounded-2xl border border-line bg-card/60 px-4 py-3 text-sm text-muted"
      >
        <summary class="cursor-pointer font-medium">{{ untracked.length }} 項以金額計價，不追蹤數量</summary>
        <p class="mt-2">{{ untracked.map((l) => l.name).join('、') }}</p>
        <p class="mt-2">
          例如「蛤100」代表 100 元，要知道當天單價才能換算成斤。需要追蹤的話，可以到
          <RouterLink to="/products" class="font-medium text-sea-600 underline">商品管理</RouterLink>
          把預設單位改成斤或尾。
        </p>
      </details>
    </StateView>

    <dialog ref="dialog" class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 backdrop:bg-ink/40">
      <div v-if="current" class="flex max-h-[85svh] flex-col">
        <header class="flex items-center gap-2 border-b border-line px-4 py-3">
          <h2 class="flex-1 text-lg font-bold">{{ current.name }}・{{ MODE_TITLE[mode] }}</h2>
          <button
            type="button"
            class="flex size-10 items-center justify-center rounded-xl hover:bg-sea-50"
            aria-label="關閉"
            @click="close"
          >
            <i-tabler-x class="size-5" />
          </button>
        </header>

        <div class="space-y-4 overflow-y-auto px-4 py-4">
          <form v-if="mode !== 'history'" class="space-y-3" novalidate @submit.prevent="submit">
            <p class="text-sm text-muted">
              目前 {{ formatQty(current.stock) }}{{ current.unit }}
              <template v-if="preview !== null">
                → <strong class="text-ink">{{ formatQty(preview) }}{{ current.unit }}</strong>
              </template>
            </p>
            <div>
              <label class="field-label" for="stock-qty">
                {{ mode === 'in' ? `這次進了多少（${current.unit}）` : `實際點到多少（${current.unit}）` }}
              </label>
              <input
                id="stock-qty"
                ref="qtyInput"
                v-model="qty"
                class="field text-2xl font-bold tabular-nums"
                type="number"
                inputmode="decimal"
                min="0"
                step="0.5"
                required
              />
              <div v-if="mode === 'in'" class="mt-2 flex gap-2">
                <button
                  v-for="n in [1, 5, 10]"
                  :key="n"
                  type="button"
                  class="btn btn-ghost min-h-10 flex-1"
                  @click="addQuick(n)"
                >
                  +{{ n }}
                </button>
              </div>
            </div>
            <div>
              <label class="field-label" for="stock-note">備註</label>
              <input
                id="stock-note"
                v-model="note"
                class="field"
                maxlength="50"
                :placeholder="mode === 'in' ? '例：第二批、批發商名稱' : '例：有 1 尾不新鮮丟掉'"
              />
            </div>
            <p v-if="formError" class="rounded-xl bg-danger-50 px-4 py-3 text-danger-600" role="alert">
              {{ formError }}
            </p>
            <button type="submit" class="btn btn-primary min-h-12 w-full" :disabled="saving">
              <i-tabler-loader-2 v-if="saving" class="size-5 animate-spin" />
              {{ mode === 'in' ? '確認進貨' : '修正庫存' }}
            </button>
          </form>

          <section>
            <h3 class="field-label">最近異動</h3>
            <p v-if="movementsLoading" class="text-sm text-muted">載入中…</p>
            <p v-else-if="!movements.length" class="text-sm text-muted">還沒有紀錄</p>
            <ul v-else class="divide-y divide-line rounded-xl border border-line">
              <li v-for="m in movements" :key="m.id" class="flex items-center gap-3 px-3 py-2 text-sm">
                <span class="w-16 shrink-0 font-medium">{{ MOVEMENT_LABEL[m.type] }}</span>
                <button
                  v-if="m.orderId"
                  type="button"
                  class="min-w-0 flex-1 truncate text-left text-sea-600 underline underline-offset-2"
                  :aria-label="`${m.note}，查看這張訂單`"
                  @click="openOrder(m.orderId)"
                >
                  {{ m.note }}
                </button>
                <span v-else class="min-w-0 flex-1 truncate text-muted">{{ m.note }}</span>
                <span class="tabular-nums" :class="m.qty < 0 ? 'text-danger-600' : 'text-ok-600'">
                  {{ signed(m.qty) }}
                </span>
                <span class="w-20 shrink-0 text-right text-xs text-muted tabular-nums">
                  餘 {{ formatQty(m.balance) }}<br />{{ timeLabel(m.createdAt) }}
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </dialog>

    <dialog ref="helpDialog" class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 backdrop:bg-ink/40">
      <div class="space-y-4 p-5">
        <div class="flex items-center gap-2">
          <h2 class="flex-1 text-lg font-bold">庫存怎麼算</h2>
          <button
            type="button"
            class="flex size-10 items-center justify-center rounded-xl hover:bg-sea-50"
            aria-label="關閉"
            @click="helpDialog?.close()"
          >
            <i-tabler-x class="size-5" />
          </button>
        </div>
        <p class="text-sm text-muted">以鱸魚為例：</p>
        <dl class="grid grid-cols-[5rem_1fr] gap-x-3 gap-y-2 text-sm">
          <dt class="font-semibold">現有 15 尾</dt>
          <dd>早上進貨的數量（或盤點後的實際數量）</dd>
          <dt class="font-semibold">待出 10 尾</dt>
          <dd>今天還沒送的訂單要用掉的量</dd>
          <dt class="font-semibold text-sea-700">剩 5 尾</dt>
          <dd>15 − 10，還可以再接單的量；不夠時會變紅色</dd>
        </dl>
        <ol class="list-decimal space-y-1 rounded-xl bg-paper p-4 pl-8 text-sm">
          <li><strong>進貨</strong>：輸入這次進了多少，現有增加</li>
          <li><strong>記單</strong>：不扣庫存，只算進「待出」（客人常改單或取消）</li>
          <li><strong>送貨清單打勾</strong>：才從現有扣掉，同時待出減少，所以「剩」不變</li>
          <li><strong>盤點</strong>：點貨後輸入實際數量，差額記在異動紀錄</li>
        </ol>
        <p class="text-xs text-muted">
          以金額計價的品項（例如「蛤100」）沒有當天單價就換算不成斤，所以不扣也不算進待出。每筆變動都能在「異動紀錄」查到是哪張訂單。
        </p>
        <button type="button" class="btn btn-primary w-full" @click="helpDialog?.close()">知道了</button>
      </div>
    </dialog>
  </AppPage>
</template>

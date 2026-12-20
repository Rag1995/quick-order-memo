<script setup lang="ts">
import { api } from '@/api/client'
import { errorMessage } from '@/composables/useAsync'
import { useResolveProduct } from '@/composables/useResolveProduct'
import { useToast } from '@/composables/useToast'
import { useCustomersStore } from '@/stores/customers'
import { useProductsStore } from '@/stores/products'
import type { Order } from '@/types'
import { itemLabel } from '@/utils/format'
import { applyProductToItems, parseOrderText } from '@/utils/parser'
import { today } from '@/utils/stats'

const products = useProductsStore()
const customers = useCustomersStore()
const { show } = useToast()
const picker = useResolveProduct()

const MAX_TEXT = 300

/* 第一次使用的提示卡，關掉後不再出現 */
const hintDismissed = useLocalStorage('qom:hint-record-dismissed', false)

/** 範例故意包含：處理方式、別名、金額單位、一個認不出的寫法 */
const SAMPLE_TEXT = '鱸魚2無刺 午1 蛤100 鹽光3'

const fillSample = () => {
  form.value.text = SAMPLE_TEXT
  textarea.value?.focus()
}

const trySample = () => {
  fillSample()
  hintDismissed.value = true
}

/* 表單：草稿存在 sessionStorage，切頁或儲存失敗時不會遺失 */
const form = useSessionStorage('qom:record-draft', { customerName: '', text: '', note: '', date: today() })
const textarea = useTemplateRef<HTMLTextAreaElement>('textarea')

/** 這張單裡「只套用這次、不記住」的對應 */
const overrides = ref<Record<string, string>>({})

const parsed = computed(() => {
  const result = parseOrderText(form.value.text, products.items)
  let items = result.items
  for (const [rawName, productId] of Object.entries(overrides.value)) {
    const product = products.byId.get(productId)
    if (product) items = applyProductToItems(items, rawName, product)
  }
  return { ...result, items }
})
const unknownCount = computed(() => parsed.value.items.filter((i) => !i.productId).length)
const matchedCustomer = computed(() => customers.items.find((c) => c.name === form.value.customerName.trim()))

const touched = ref(false)
const formError = computed(() => {
  if (!form.value.text.trim()) return '請輸入訂單內容'
  if (form.value.text.length > MAX_TEXT) return `訂單內容最多 ${MAX_TEXT} 個字`
  if (parsed.value.items.length === 0) return '沒有辨識到品項，請用「品名＋數量」的寫法，例如：鱸魚2'
  if (form.value.customerName.length > 20) return '客人稱呼最多 20 個字'
  return null
})

const saving = ref(false)
const saveError = ref<string | null>(null)
const todayOrders = ref<Order[]>([])

const loadToday = async () => {
  try {
    todayOrders.value = (await api.orders.list(form.value.date)).slice().reverse()
  } catch {
    todayOrders.value = []
  }
}

onMounted(() => {
  products.load()
  customers.load()
  loadToday()
  textarea.value?.focus()
})

const resolve = async (rawName: string) => {
  const product = await picker.ask(rawName)
  // 選擇記住時，別名存好後 parsed 會自動重新辨識；沒記住的只套用在這張單
  if (product) overrides.value = { ...overrides.value, [rawName]: product.id }
}

const useCustomerNote = () => {
  const c = matchedCustomer.value
  if (!c) return
  form.value.note = [c.location, c.note].filter(Boolean).join('　')
}

const submit = async () => {
  touched.value = true
  saveError.value = null
  if (formError.value) return
  saving.value = true
  try {
    const order = await api.orders.create({
      date: form.value.date,
      customerId: matchedCustomer.value?.id ?? null,
      customerName: form.value.customerName.trim(),
      raw: form.value.text.trim(),
      items: parsed.value.items,
      note: form.value.note.trim(),
    })
    show(unknownCount.value ? `已儲存，有 ${unknownCount.value} 個品項待確認` : '已儲存', 'success')
    todayOrders.value.unshift(order)
    if (!matchedCustomer.value && order.customerId) customers.load()
    form.value = { customerName: '', text: '', note: '', date: form.value.date }
    touched.value = false
    overrides.value = {}
    await nextTick()
    textarea.value?.focus()
  } catch (e) {
    // 失敗時保留輸入內容，讓使用者可以直接重試
    saveError.value = errorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppPage title="紀錄訂單">
    <StateView :loading="!products.loaded && products.loading" :error="products.error" @retry="products.load(true)">
      <aside v-if="!hintDismissed" class="mb-4 rounded-2xl border border-sea-100 bg-sea-50 p-4 text-sea-700">
        <div class="flex items-start gap-2">
          <h2 class="flex-1 font-bold">第一次使用？</h2>
          <button
            type="button"
            class="-mt-1 -mr-1 flex size-9 items-center justify-center rounded-xl hover:bg-sea-100"
            aria-label="關閉提示"
            @click="hintDismissed = true"
          >
            <i-tabler-x class="size-5" />
          </button>
        </div>
        <ol class="mt-1 list-decimal space-y-1 pl-5 text-sm">
          <li>照平常的寫法打字，例如「鱸魚2無刺 午1」，也可以按鍵盤的麥克風用說的</li>
          <li>下方會即時拆成品項，<strong>黃色</strong>的是認不出的寫法，點一下選擇是哪個商品</li>
          <li>勾選「記住」之後，下次同樣的寫法會自動對應</li>
        </ol>
        <button type="button" class="btn btn-primary mt-3 min-h-10 text-sm" @click="trySample">用範例試試看</button>
      </aside>

      <form class="space-y-4" novalidate @submit.prevent="submit">
        <div>
          <label class="field-label" for="customer">客人</label>
          <input
            id="customer"
            v-model="form.customerName"
            class="field"
            list="customer-list"
            maxlength="20"
            placeholder="稱呼，例如：陳姐（可空白）"
            autocomplete="off"
          />
          <datalist id="customer-list">
            <option v-for="c in customers.items" :key="c.id" :value="c.name" />
          </datalist>
          <p v-if="matchedCustomer" class="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
            <i-tabler-map-pin class="size-4" />
            {{ [matchedCustomer.location, matchedCustomer.note].filter(Boolean).join('・') || '沒有地點資料' }}
            <button
              v-if="matchedCustomer.location || matchedCustomer.note"
              type="button"
              class="font-medium text-sea-600 underline"
              @click="useCustomerNote"
            >
              帶入備註
            </button>
          </p>
        </div>

        <div>
          <div class="flex items-baseline justify-between">
            <label class="field-label" for="order-text">要什麼（照平常的寫法）</label>
            <button
              v-if="!form.text"
              type="button"
              class="text-sm font-medium text-sea-600 underline underline-offset-2"
              @click="fillSample"
            >
              填入範例
            </button>
          </div>
          <textarea
            id="order-text"
            ref="textarea"
            v-model="form.text"
            class="field min-h-28 text-xl leading-relaxed"
            :maxlength="MAX_TEXT + 50"
            placeholder="例：鱸魚2無刺 午1 蛤100"
            :aria-invalid="touched && !!formError"
            aria-describedby="order-text-hint"
          />
          <p id="order-text-hint" class="mt-1 flex justify-between text-xs text-muted">
            <span>用空白隔開品項，處理方式寫在後面；也可以按鍵盤上的麥克風用說的</span>
            <span :class="{ 'text-danger-600': form.text.length > MAX_TEXT }"
              >{{ form.text.length }}/{{ MAX_TEXT }}</span
            >
          </p>
        </div>

        <ParsedPreview
          v-if="form.text.trim()"
          :items="parsed.items"
          :leftovers="parsed.leftovers"
          :by-id="products.byId"
          class="card p-3"
          @resolve="resolve"
        />

        <div>
          <label class="field-label" for="note">地點／時間</label>
          <input id="note" v-model="form.note" class="field" maxlength="100" placeholder="例：7:00 前、管理室代收" />
        </div>

        <div class="flex items-center gap-2 text-sm text-muted">
          <label for="date">日期</label>
          <input id="date" v-model="form.date" type="date" class="field w-auto py-2" @change="loadToday" />
        </div>

        <p v-if="touched && formError" class="rounded-xl bg-danger-50 px-4 py-3 text-danger-600" role="alert">
          {{ formError }}
        </p>
        <div v-if="saveError" class="rounded-xl bg-danger-50 px-4 py-3 text-danger-600" role="alert">
          <p class="font-semibold">儲存失敗：{{ saveError }}</p>
          <p class="text-sm">剛剛輸入的內容都還在，可以直接再按一次儲存。</p>
        </div>

        <button type="submit" class="btn btn-primary w-full min-h-14 text-lg" :disabled="saving">
          <i-tabler-loader-2 v-if="saving" class="size-5 animate-spin" />
          <i-tabler-check v-else class="size-6" />
          {{ saving ? '儲存中…' : saveError ? '重新儲存' : '儲存訂單' }}
        </button>
      </form>

      <section v-if="todayOrders.length" class="mt-8">
        <div class="mb-2 flex items-baseline justify-between">
          <h2 class="font-bold">這天已記 {{ todayOrders.length }} 筆</h2>
          <RouterLink to="/stats" class="text-sm font-medium text-sea-600">看統計 →</RouterLink>
        </div>
        <ul class="card divide-y divide-line">
          <li v-for="o in todayOrders.slice(0, 8)" :key="o.id" class="px-4 py-3">
            <p class="font-medium">{{ o.customerName || '（未填客人）' }}</p>
            <p class="text-sm text-muted">{{ o.items.map((i) => itemLabel(i, products.byId)).join('、') }}</p>
          </li>
        </ul>
      </section>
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

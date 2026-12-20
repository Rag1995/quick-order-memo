<script setup lang="ts">
import type { Product, Unit } from '@/types'
import { UNITS } from '@/types'
import { suggestProducts } from '@/utils/parser'

/**
 * 「這個寫法是哪個商品？」
 * 相似名稱只當作建議排在前面，最後一定由人決定，不自動合併。
 */
const props = defineProps<{ open: boolean; rawName: string; products: Product[]; busy?: boolean }>()
const emit = defineEmits<{
  close: []
  pick: [payload: { product: Product; remember: boolean }]
  create: [payload: { name: string; unit: Unit; remember: boolean }]
}>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const remember = ref(true)
const keyword = ref('')
const newName = ref('')
const newUnit = ref<Unit>('尾')

watch(
  () => props.open,
  (open) => {
    if (open) {
      keyword.value = ''
      newName.value = props.rawName
      newUnit.value = '尾'
      remember.value = true
      dialog.value?.showModal()
    } else {
      dialog.value?.close()
    }
  },
)

const suggestions = computed(() => suggestProducts(props.rawName, props.products))
const filtered = computed(() => {
  const k = keyword.value.trim()
  const list = k ? props.products.filter((p) => [p.name, ...p.aliases].some((n) => n.includes(k))) : props.products
  const top = new Set(suggestions.value.map((p) => p.id))
  return k ? list : list.filter((p) => !top.has(p.id))
})
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 backdrop:bg-ink/40"
    @close="emit('close')"
    @cancel.prevent="emit('close')"
  >
    <div class="flex max-h-[85svh] flex-col">
      <header class="flex items-center gap-2 border-b border-line px-4 py-3">
        <h2 class="flex-1 text-lg font-bold">「{{ rawName }}」是哪個商品？</h2>
        <button
          type="button"
          class="flex size-10 items-center justify-center rounded-xl hover:bg-sea-50"
          aria-label="關閉"
          @click="emit('close')"
        >
          <i-tabler-x class="size-5" />
        </button>
      </header>

      <div class="space-y-4 overflow-y-auto px-4 py-4">
        <label class="flex items-center gap-2 rounded-xl bg-sea-50 px-3 py-2 text-sm">
          <input v-model="remember" type="checkbox" class="size-5 accent-sea-600" />
          記住「{{ rawName }}」這個寫法，下次自動對應
        </label>

        <div v-if="suggestions.length && !keyword">
          <p class="field-label">可能是</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="p in suggestions"
              :key="p.id"
              type="button"
              class="btn btn-ghost justify-start border-sea-500/40"
              :disabled="busy"
              @click="emit('pick', { product: p, remember })"
            >
              {{ p.name }}
            </button>
          </div>
        </div>

        <div>
          <label class="field-label" for="picker-search">{{
            suggestions.length && !keyword ? '其他商品' : '選擇商品'
          }}</label>
          <input id="picker-search" v-model="keyword" class="field mb-2" placeholder="搜尋品名或別名" />
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="p in filtered"
              :key="p.id"
              type="button"
              class="btn btn-ghost justify-start"
              :disabled="busy"
              @click="emit('pick', { product: p, remember })"
            >
              {{ p.name }}
            </button>
          </div>
        </div>

        <form
          class="space-y-2 border-t border-line pt-4"
          @submit.prevent="emit('create', { name: newName.trim(), unit: newUnit, remember })"
        >
          <p class="field-label">都不是？新增商品</p>
          <div class="flex gap-2">
            <input v-model="newName" class="field flex-1" maxlength="20" required aria-label="新商品名稱" />
            <select v-model="newUnit" class="field w-24" aria-label="預設單位">
              <option v-for="u in UNITS" :key="u" :value="u">{{ u }}</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary w-full" :disabled="busy || !newName.trim()">
            <i-tabler-plus class="size-5" />
            新增並對應
          </button>
        </form>
      </div>
    </div>
  </dialog>
</template>

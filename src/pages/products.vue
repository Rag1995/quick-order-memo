<script setup lang="ts">
import { errorMessage } from '@/composables/useAsync'
import { useToast } from '@/composables/useToast'
import { useProductsStore } from '@/stores/products'
import type { Product, Unit } from '@/types'
import { UNITS } from '@/types'

const products = useProductsStore()
const { show } = useToast()

onMounted(() => products.load(true))

const keyword = ref('')
const list = computed(() => {
  const k = keyword.value.trim()
  return k ? products.items.filter((p) => [p.name, ...p.aliases].some((n) => n.includes(k))) : products.items
})

/* 新增商品 */
const adding = ref(false)
const newName = ref('')
const newUnit = ref<Unit>('尾')
const addProduct = async () => {
  if (!newName.value.trim()) return
  adding.value = true
  try {
    await products.create({ name: newName.value.trim(), defaultUnit: newUnit.value })
    show(`已新增「${newName.value.trim()}」`, 'success')
    newName.value = ''
  } catch (e) {
    show(errorMessage(e), 'error')
  } finally {
    adding.value = false
  }
}

/* 別名與單位 */
const aliasDraft = ref<Record<string, string>>({})
const busyId = ref<string | null>(null)

const run = async (id: string, task: () => Promise<unknown>) => {
  busyId.value = id
  try {
    await task()
  } catch (e) {
    show(errorMessage(e), 'error')
  } finally {
    busyId.value = null
  }
}

const addAlias = (p: Product) => {
  const alias = (aliasDraft.value[p.id] ?? '').trim()
  if (!alias) return
  run(p.id, async () => {
    await products.addAlias(p.id, alias)
    aliasDraft.value[p.id] = ''
  })
}

const removeAlias = (p: Product, alias: string) => {
  run(p.id, () => products.update(p.id, { aliases: p.aliases.filter((a) => a !== alias) }))
}

const changeUnit = (p: Product, unit: Unit) => {
  // 庫存數字不會自動換算（例如 10 尾不等於 10 斤），先提醒
  if (
    p.stock > 0 &&
    !confirm(
      `${p.name} 目前庫存 ${p.stock}${p.defaultUnit}，改單位後數字不會換算，之後請到庫存管理重新盤點。確定要改嗎？`,
    )
  ) {
    const select = document.activeElement as HTMLSelectElement | null
    if (select) select.value = p.defaultUnit
    return
  }
  run(p.id, () => products.update(p.id, { defaultUnit: unit }))
}
</script>

<template>
  <AppPage title="商品管理">
    <p class="mb-4 text-sm text-muted">
      「常用寫法」就是記單時的簡寫，例如把「吳」設成吳郭魚的寫法，之後打「吳3」就會自動對應。沒寫單位時使用「預設單位」。
    </p>

    <form class="card mb-4 flex gap-2 p-3" @submit.prevent="addProduct">
      <input
        v-model="newName"
        class="field flex-1"
        maxlength="20"
        placeholder="新增商品，例如：白帶魚"
        aria-label="新商品名稱"
      />
      <select v-model="newUnit" class="field w-20" aria-label="預設單位">
        <option v-for="u in UNITS" :key="u" :value="u">{{ u }}</option>
      </select>
      <button type="submit" class="btn btn-primary px-4" :disabled="adding || !newName.trim()" aria-label="新增商品">
        <i-tabler-plus class="size-5" />
      </button>
    </form>

    <label class="relative mb-4 block">
      <span class="sr-only">搜尋商品</span>
      <i-tabler-search class="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
      <input v-model="keyword" class="field pl-11" placeholder="搜尋品名或寫法" />
    </label>

    <StateView
      :loading="products.loading && !products.items.length"
      :error="products.error"
      :empty="!list.length"
      empty-text="找不到符合的商品"
      @retry="products.load(true)"
    >
      <ul class="space-y-2">
        <li v-for="p in list" :key="p.id" class="card p-4" :class="{ 'opacity-60': busyId === p.id }">
          <div class="flex items-center gap-2">
            <h3 class="flex-1 text-lg font-bold">{{ p.name }}</h3>
            <label class="flex items-center gap-1 text-sm text-muted">
              預設
              <select
                class="field w-auto py-1.5"
                :value="p.defaultUnit"
                :disabled="busyId === p.id"
                @change="changeUnit(p, ($event.target as HTMLSelectElement).value as Unit)"
              >
                <option v-for="u in UNITS" :key="u" :value="u">{{ u }}</option>
              </select>
            </label>
          </div>
          <div class="mt-2 flex flex-wrap items-center gap-1.5">
            <span class="text-sm text-muted">常用寫法</span>
            <span v-for="a in p.aliases" :key="a" class="chip bg-sea-50 pr-1 text-sea-700">
              {{ a }}
              <button
                type="button"
                class="flex size-6 items-center justify-center rounded-full hover:bg-sea-100"
                :aria-label="`移除寫法 ${a}`"
                :disabled="busyId === p.id"
                @click="removeAlias(p, a)"
              >
                <i-tabler-x class="size-3.5" />
              </button>
            </span>
            <form class="flex" @submit.prevent="addAlias(p)">
              <input
                v-model="aliasDraft[p.id]"
                class="w-24 rounded-full border border-dashed border-line bg-transparent px-3 py-1 text-sm focus:border-sea-500 focus:outline-none"
                maxlength="10"
                placeholder="＋ 新寫法"
                :aria-label="`${p.name} 新增寫法`"
                :disabled="busyId === p.id"
              />
            </form>
          </div>
        </li>
      </ul>
    </StateView>
  </AppPage>
</template>

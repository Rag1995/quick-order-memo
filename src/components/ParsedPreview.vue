<script setup lang="ts">
import type { OrderItem, Product } from '@/types'
import { formatQty } from '@/utils/stats'

const props = defineProps<{ items: OrderItem[]; leftovers: string[]; byId: Map<string, Product> }>()
defineEmits<{ resolve: [rawName: string] }>()

const unknownCount = computed(() => props.items.filter((i) => !i.productId).length)
</script>

<template>
  <section aria-label="辨識結果" class="space-y-2">
    <p class="text-sm text-muted">
      辨識出 <strong class="text-ink">{{ items.length }}</strong> 個品項
      <template v-if="unknownCount">
        ，<strong class="text-warn-700">{{ unknownCount }} 個待確認</strong>（點一下選擇是哪個商品）
      </template>
    </p>
    <ul class="flex flex-wrap gap-2">
      <li v-for="(item, i) in items" :key="i">
        <span v-if="item.productId" class="chip border border-sea-100 bg-sea-50 text-sea-700">
          <strong class="font-semibold">{{ byId.get(item.productId)?.name ?? item.rawName }}</strong>
          <span>{{ formatQty(item.qty) }}{{ item.unit }}</span>
          <span v-if="item.options.length" class="text-xs text-muted">{{ item.options.join('、') }}</span>
        </span>
        <button
          v-else
          type="button"
          class="chip border border-dashed border-warn-200 bg-warn-50 text-warn-700 hover:border-warn-700"
          @click="$emit('resolve', item.rawName)"
        >
          <i-tabler-alert-triangle class="size-4" />
          <strong class="font-semibold">{{ item.rawName }}</strong>
          <span>{{ formatQty(item.qty) }}{{ item.unit }}</span>
          <span v-if="item.options.length" class="text-xs">{{ item.options.join('、') }}</span>
        </button>
      </li>
    </ul>
    <p v-if="leftovers.length" class="text-sm text-muted">
      未辨識的文字（會保留在原始內容）：{{ leftovers.join('、') }}
    </p>
  </section>
</template>

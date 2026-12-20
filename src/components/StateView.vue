<script setup lang="ts">
/** 統一的載入中／錯誤／空資料畫面 */
defineProps<{ loading?: boolean; error?: string | null; empty?: boolean; emptyText?: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="loading" class="flex items-center justify-center gap-2 py-12 text-muted" role="status">
    <i-tabler-loader-2 class="size-5 animate-spin" />
    載入中…
  </div>
  <div v-else-if="error" class="card flex flex-col items-center gap-3 px-4 py-8 text-center" role="alert">
    <i-tabler-alert-triangle class="size-8 text-danger-600" />
    <p class="text-ink">{{ error }}</p>
    <button type="button" class="btn btn-ghost" @click="$emit('retry')">
      <i-tabler-refresh class="size-5" />
      重新載入
    </button>
  </div>
  <div v-else-if="empty" class="flex flex-col items-center gap-4 py-12 text-center text-muted">
    <p>{{ emptyText ?? '目前沒有資料' }}</p>
    <!-- 空畫面也給下一步，例如「去記第一筆單」 -->
    <slot name="empty-action" />
  </div>
  <slot v-else />
</template>

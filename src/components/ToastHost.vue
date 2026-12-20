<script setup lang="ts">
import { useToast } from '@/composables/useToast'

const { toasts, dismiss } = useToast()
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    aria-live="polite"
  >
    <TransitionGroup
      enter-from-class="translate-y-2 opacity-0"
      leave-to-class="opacity-0"
      enter-active-class="transition"
      leave-active-class="transition"
    >
      <button
        v-for="t in toasts"
        :key="t.id"
        type="button"
        class="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-xl px-4 py-3 text-left font-medium text-white shadow-lg"
        :class="{
          'bg-ok-600': t.kind === 'success',
          'bg-danger-600': t.kind === 'error',
          'bg-ink': t.kind === 'info',
        }"
        @click="dismiss(t.id)"
      >
        <i-tabler-circle-check v-if="t.kind === 'success'" class="size-5 shrink-0" />
        <i-tabler-alert-triangle v-else-if="t.kind === 'error'" class="size-5 shrink-0" />
        <span>{{ t.message }}</span>
      </button>
    </TransitionGroup>
  </div>
</template>

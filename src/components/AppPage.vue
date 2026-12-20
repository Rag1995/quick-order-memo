<script setup lang="ts">
withDefaults(defineProps<{ title: string; back?: boolean }>(), { back: true })
</script>

<template>
  <div class="mx-auto flex min-h-svh max-w-xl flex-col">
    <header class="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-paper/95 px-3 py-2 backdrop-blur">
      <RouterLink
        v-if="back"
        to="/"
        class="flex size-11 items-center justify-center rounded-xl text-ink hover:bg-sea-50"
        aria-label="回首頁"
      >
        <i-tabler-chevron-left class="size-6" />
      </RouterLink>
      <h1 class="flex-1 truncate text-xl font-bold" :class="{ 'pl-2': !back }">{{ title }}</h1>
      <slot name="actions" />
    </header>
    <main class="flex-1 px-4 pt-4 pb-24">
      <slot />
    </main>
  </div>
</template>

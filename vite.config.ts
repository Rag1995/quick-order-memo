/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import IconsResolver from 'unplugin-icons/resolver'
import Icons from 'unplugin-icons/vite'
import Components from 'unplugin-vue-components/vite'
import { defineConfig } from 'vite'
import VueRouter from 'vue-router/vite'

// https://vite.dev/config/
export default defineConfig({
  // 部署到 GitHub Pages 子路徑時設定，例如 VITE_BASE=/quick-order-memo/
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    vue(),
    VueRouter(),
    AutoImport({
      dts: 'src/auto-imports.d.ts',
      imports: [
        'vue',
        'vue-router',
        '@vueuse/core',
        'pinia',
        {
          from: '@vueuse/core',
          imports: ['createFetch'],
        },
      ],
    }),
    Components({
      directoryAsNamespace: true,
      collapseSamePrefixes: true,
      dts: 'src/vue-components.d.ts',
      dirs: ['src/components'],
      resolvers: [IconsResolver({ prefix: 'i' })],
    }),
    Icons({ compiler: 'vue3' }),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
  },
})

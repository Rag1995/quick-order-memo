import './style.css'

import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import router from './router'

// 本示範沒有真正的後端：先啟動 Mock Service Worker 攔截 /api 請求，再掛載 App
import('./mocks/browser')
  .then(({ startMockApi }) => startMockApi())
  .catch((error) => console.error('Mock API 啟動失敗', error))
  .finally(() => {
    createApp(App).use(router).use(createPinia()).mount('#app')
  })

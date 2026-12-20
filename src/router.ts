import { createRouter, createWebHashHistory } from 'vue-router'
import { handleHotUpdate, routes } from 'vue-router/auto-routes'

// 使用 hash 模式：部署在 GitHub Pages 這類靜態主機時，重新整理不會 404
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

if (import.meta.hot) {
  handleHotUpdate(router)
}

export default router

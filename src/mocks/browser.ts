import { setupWorker } from 'msw/browser'

import { handlers } from './handlers'

export const worker = setupWorker(...handlers)

export const startMockApi = () => {
  return worker.start({
    // 部署在子路徑（例如 GitHub Pages）時，worker 也要跟著 base 路徑
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    onUnhandledFrame: 'bypass', // MSW v3 起由 onUnhandledRequest 改名
    quiet: true,
  })
}

import { delay, http, HttpResponse, type PathParams } from 'msw'

import * as service from './service'
import { ServiceError } from './service'
import { SIMULATE_KEY, type SimulateMode } from './simulate'

/**
 * Mock API（Mock Service Worker）。
 * 這裡的所有端點都是模擬的，正式版應由真正的後端提供。
 */

/** 跟著 Vite 的 base 路徑，部署在子路徑時也能攔截 */
const API = `${import.meta.env.BASE_URL}api`.replace(/\/{2,}/g, '/')

const simulateMode = (): SimulateMode => {
  try {
    return (localStorage.getItem(SIMULATE_KEY) as SimulateMode) || 'normal'
  } catch {
    return 'normal'
  }
}

type Handler = (ctx: { stallId: string; request: Request; params: Record<string, string>; url: URL }) => unknown

/** 共用流程：模擬延遲 → 驗證身分 → 執行 → 統一錯誤格式 */
const route = (handler: Handler, status = 200) => {
  return async ({ request, params }: { request: Request; params: PathParams }) => {
    const mode = simulateMode()
    await delay(mode === 'slow' ? 2000 : 250)
    if (mode === 'error' && request.method !== 'GET') {
      return HttpResponse.json({ message: '伺服器暫時無法回應（模擬錯誤）' }, { status: 503 })
    }
    try {
      const stallId = service.authenticate(request.headers.get('Authorization'))
      const result = await handler({
        stallId,
        request,
        params: params as Record<string, string>,
        url: new URL(request.url),
      })
      if (result === undefined) return new HttpResponse(null, { status: 204 })
      return HttpResponse.json(result as object, { status })
    } catch (error) {
      if (error instanceof ServiceError) {
        return HttpResponse.json({ message: error.message }, { status: error.status })
      }
      if (error instanceof SyntaxError) {
        return HttpResponse.json({ message: '資料格式錯誤' }, { status: 400 })
      }
      // 不把內部錯誤細節回給前端
      console.error(error)
      return HttpResponse.json({ message: '系統發生錯誤' }, { status: 500 })
    }
  }
}

const body = (request: Request) => request.json() as Promise<Record<string, never>>

export const handlers = [
  http.get(
    `${API}/products`,
    route(({ stallId }) => service.listProducts(stallId)),
  ),
  http.post(
    `${API}/products`,
    route(async ({ stallId, request }) => service.createProduct(stallId, await body(request)), 201),
  ),
  http.patch(
    `${API}/products/:id`,
    route(async ({ stallId, request, params }) => service.updateProduct(stallId, params.id!, await body(request))),
  ),
  http.post(
    `${API}/products/:id/aliases`,
    route(async ({ stallId, request, params }) =>
      service.addAlias(stallId, params.id!, ((await body(request)) as { alias?: unknown }).alias),
    ),
  ),

  http.post(
    `${API}/products/:id/stock`,
    route(async ({ stallId, request, params }) => service.changeStock(stallId, params.id!, await body(request)), 201),
  ),
  http.get(
    `${API}/products/:id/movements`,
    route(({ stallId, params }) => service.listMovements(stallId, params.id!)),
  ),
  http.get(
    `${API}/inventory`,
    route(({ stallId, url }) => service.inventory(stallId, url.searchParams.get('date'))),
  ),

  http.get(
    `${API}/customers`,
    route(({ stallId }) => service.listCustomers(stallId)),
  ),
  http.post(
    `${API}/customers`,
    route(async ({ stallId, request }) => service.createCustomer(stallId, await body(request)), 201),
  ),
  http.patch(
    `${API}/customers/:id`,
    route(async ({ stallId, request, params }) => service.updateCustomer(stallId, params.id!, await body(request))),
  ),
  http.delete(
    `${API}/customers/:id`,
    route(({ stallId, params }) => service.deleteCustomer(stallId, params.id!)),
  ),

  http.get(
    `${API}/orders`,
    route(({ stallId, url }) => service.listOrders(stallId, url.searchParams.get('date'))),
  ),
  http.get(
    `${API}/orders/:id`,
    route(({ stallId, params }) => service.getOrder(stallId, params.id!)),
  ),
  http.post(
    `${API}/orders`,
    route(async ({ stallId, request }) => service.createOrder(stallId, await body(request)), 201),
  ),
  http.patch(
    `${API}/orders/:id`,
    route(async ({ stallId, request, params }) => service.updateOrder(stallId, params.id!, await body(request))),
  ),
  http.delete(
    `${API}/orders/:id`,
    route(({ stallId, params }) => service.deleteOrder(stallId, params.id!)),
  ),
  http.post(
    `${API}/items/relink`,
    route(async ({ stallId, request }) => {
      const { rawName, productId } = (await body(request)) as { rawName?: unknown; productId?: unknown }
      return { updated: service.relinkItems(stallId, rawName, productId) }
    }),
  ),

  http.get(
    `${API}/stats/daily`,
    route(({ stallId, url }) => service.dailyStats(stallId, url.searchParams.get('date'))),
  ),
]

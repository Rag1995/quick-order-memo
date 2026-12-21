import type {
  Customer,
  InventoryLine,
  Order,
  OrderInput,
  OrderUpdateResult,
  Product,
  StatLine,
  StockMovement,
} from '@/types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/**
 * 示範用的攤位 token。
 * 正式版應由登入流程取得並由後端驗證，不能寫死在前端程式裡。
 */
const DEMO_TOKEN = 'demo-token-stall-a'

const API_BASE = `${import.meta.env.BASE_URL}api`.replace(/\/{2,}/g, '/')

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${DEMO_TOKEN}`,
        ...init.headers,
      },
    })
  } catch {
    throw new ApiError(0, '網路連線失敗，請稍後再試')
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.message ?? `發生錯誤（${res.status}）`)
  return data as T
}

const json = (method: string, data: unknown): RequestInit => ({ method, body: JSON.stringify(data) })

export const api = {
  products: {
    list: () => request<Product[]>('/products'),
    create: (input: Pick<Product, 'name' | 'defaultUnit'>) => request<Product>('/products', json('POST', input)),
    update: (id: string, input: Partial<Product>) => request<Product>(`/products/${id}`, json('PATCH', input)),
    addAlias: (id: string, alias: string) => request<Product>(`/products/${id}/aliases`, json('POST', { alias })),
  },
  stock: {
    inventory: (date: string) => request<InventoryLine[]>(`/inventory?date=${encodeURIComponent(date)}`),
    change: (productId: string, input: { type: 'in' | 'adjust'; qty: number; note?: string }) =>
      request<{ product: Product; movement: StockMovement }>(`/products/${productId}/stock`, json('POST', input)),
    movements: (productId: string) => request<StockMovement[]>(`/products/${productId}/movements`),
  },
  customers: {
    list: () => request<Customer[]>('/customers'),
    create: (input: Omit<Customer, 'id'>) => request<Customer>('/customers', json('POST', input)),
    update: (id: string, input: Partial<Customer>) => request<Customer>(`/customers/${id}`, json('PATCH', input)),
    remove: (id: string) => request<void>(`/customers/${id}`, { method: 'DELETE' }),
  },
  orders: {
    list: (date: string) => request<Order[]>(`/orders?date=${encodeURIComponent(date)}`),
    get: (id: string) => request<Order>(`/orders/${encodeURIComponent(id)}`),
    create: (input: OrderInput) => request<Order>('/orders', json('POST', input)),
    update: (id: string, input: Partial<Order>) => request<OrderUpdateResult>(`/orders/${id}`, json('PATCH', input)),
    remove: (id: string) => request<void>(`/orders/${id}`, { method: 'DELETE' }),
    relink: (rawName: string, productId: string) =>
      request<{ updated: number }>('/items/relink', json('POST', { rawName, productId })),
  },
  stats: {
    daily: (date: string) =>
      request<{ date: string; orderCount: number; lines: StatLine[]; unmatchedCount: number }>(
        `/stats/daily?date=${encodeURIComponent(date)}`,
      ),
  },
}

import type { Customer, Order, OrderInput, OrderItem, Product, StatLine } from '@/types'
import { UNITS } from '@/types'
import { normalizeName } from '@/utils/parser'
import { aggregateOrders } from '@/utils/stats'

import { getDb, saveDb, type StallData } from './db'

/**
 * 模擬後端的商業邏輯。
 * 所有驗證都在這裡「再做一次」：前端驗證只是為了使用體驗，
 * 不能取代後端驗證（任何人都能繞過畫面直接呼叫 API）。
 */

export class ServiceError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** 示範用 token → 攤位。正式版應由後端簽發並驗證（例如 JWT），不可寫死在前端 */
const TOKENS: Record<string, string> = {
  'demo-token-stall-a': 'stall-a',
  'demo-token-stall-b': 'stall-b',
}

export const authenticate = (authorization: string | null): string => {
  const token = authorization?.replace(/^Bearer\s+/i, '') ?? ''
  const stallId = TOKENS[token]
  if (!stallId) throw new ServiceError(401, '未登入或登入已失效')
  return stallId
}

const stall = (stallId: string): StallData => {
  const data = getDb()[stallId]
  if (!data) throw new ServiceError(401, '找不到攤位')
  return data
}

const nextId = (data: StallData, prefix: string): string => {
  data.seq += 1
  return `${prefix}${data.seq}`
}

const requireText = (value: unknown, field: string, max: number, required = true): string => {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string') throw new ServiceError(400, `${field}格式錯誤`)
  const text = value.trim()
  if (required && !text) throw new ServiceError(400, `請填寫${field}`)
  if (text.length > max) throw new ServiceError(400, `${field}最多 ${max} 個字`)
  return text
}

/** 找不到時一律回 404；屬於別的攤位時回 403，示範越權存取的防護 */
const findOwned = <T extends { id: string }>(
  stallId: string,
  key: 'products' | 'customers' | 'orders',
  id: string,
): T => {
  const own = (stall(stallId)[key] as unknown as T[]).find((x) => x.id === id)
  if (own) return own
  const db = getDb()
  const otherOwner = Object.entries(db).some(
    ([sid, data]) => sid !== stallId && (data[key] as unknown as T[]).some((x) => x.id === id),
  )
  if (otherOwner) throw new ServiceError(403, '沒有權限存取這筆資料')
  throw new ServiceError(404, '找不到資料')
}

/* ---------------- 商品 ---------------- */

export const listProducts = (stallId: string): Product[] => {
  return stall(stallId).products
}

const assertNameFree = (data: StallData, name: string, exceptId?: string) => {
  const key = normalizeName(name)
  const owner = data.products.find(
    (p) => p.id !== exceptId && (normalizeName(p.name) === key || p.aliases.some((a) => normalizeName(a) === key)),
  )
  if (owner) throw new ServiceError(409, `「${name}」已經是「${owner.name}」的名稱或別名`)
}

const validateUnit = (unit: unknown): Product['defaultUnit'] => {
  if (!UNITS.includes(unit as Product['defaultUnit'])) throw new ServiceError(400, '單位不正確')
  return unit as Product['defaultUnit']
}

export const createProduct = (stallId: string, input: Partial<Product>): Product => {
  const data = stall(stallId)
  const name = requireText(input.name, '品名', 20)
  assertNameFree(data, name)
  const product: Product = { id: nextId(data, 'p'), name, defaultUnit: validateUnit(input.defaultUnit), aliases: [] }
  data.products.push(product)
  saveDb()
  return product
}

export const updateProduct = (stallId: string, id: string, input: Partial<Product>): Product => {
  const data = stall(stallId)
  const product = findOwned<Product>(stallId, 'products', id)
  if (input.name !== undefined) {
    const name = requireText(input.name, '品名', 20)
    assertNameFree(data, name, id)
    product.name = name
  }
  if (input.defaultUnit !== undefined) product.defaultUnit = validateUnit(input.defaultUnit)
  if (input.aliases !== undefined) {
    if (!Array.isArray(input.aliases) || input.aliases.length > 30) throw new ServiceError(400, '別名格式錯誤')
    const aliases = [...new Set(input.aliases.map((a) => requireText(a, '別名', 10)))]
    for (const a of aliases) assertNameFree(data, a, id)
    product.aliases = aliases
  }
  saveDb()
  return product
}

export const addAlias = (stallId: string, id: string, alias: unknown): Product => {
  const data = stall(stallId)
  const product = findOwned<Product>(stallId, 'products', id)
  const text = requireText(alias, '別名', 10)
  if (normalizeName(text) === normalizeName(product.name) || product.aliases.includes(text)) return product
  assertNameFree(data, text, id)
  product.aliases.push(text)
  saveDb()
  return product
}

/* ---------------- 客戶 ---------------- */

export const listCustomers = (stallId: string): Customer[] => {
  return stall(stallId).customers
}

const validateCustomer = (input: Partial<Customer>) => {
  const phone = requireText(input.phone, '電話', 20, false)
  if (phone && !/^[\d\s+-]{6,20}$/.test(phone)) throw new ServiceError(400, '電話格式不正確')
  return {
    name: requireText(input.name, '客人稱呼', 20),
    phone,
    location: requireText(input.location, '地點', 50, false),
    note: requireText(input.note, '備註', 100, false),
  }
}

export const createCustomer = (stallId: string, input: Partial<Customer>): Customer => {
  const data = stall(stallId)
  const fields = validateCustomer(input)
  if (data.customers.some((c) => c.name === fields.name))
    throw new ServiceError(409, `已經有「${fields.name}」這位客人`)
  const customer: Customer = { id: nextId(data, 'c'), ...fields }
  data.customers.push(customer)
  saveDb()
  return customer
}

export const updateCustomer = (stallId: string, id: string, input: Partial<Customer>): Customer => {
  const data = stall(stallId)
  const customer = findOwned<Customer>(stallId, 'customers', id)
  const fields = validateCustomer({ ...customer, ...input })
  if (data.customers.some((c) => c.id !== id && c.name === fields.name))
    throw new ServiceError(409, `已經有「${fields.name}」這位客人`)
  Object.assign(customer, fields)
  saveDb()
  return customer
}

export const deleteCustomer = (stallId: string, id: string): void => {
  const data = stall(stallId)
  findOwned<Customer>(stallId, 'customers', id)
  data.customers = data.customers.filter((c) => c.id !== id)
  for (const o of data.orders) if (o.customerId === id) o.customerId = null
  saveDb()
}

/* ---------------- 訂單 ---------------- */

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export const listOrders = (stallId: string, date: string | null): Order[] => {
  if (date && !DATE_PATTERN.test(date)) throw new ServiceError(400, '日期格式錯誤')
  const orders = stall(stallId).orders
  return date ? orders.filter((o) => o.date === date) : orders
}

export const getOrder = (stallId: string, id: string): Order => {
  return findOwned<Order>(stallId, 'orders', id)
}

const validateItems = (data: StallData, items: unknown): OrderItem[] => {
  if (!Array.isArray(items) || items.length === 0) throw new ServiceError(400, '至少要有一個品項')
  if (items.length > 50) throw new ServiceError(400, '品項太多，請分成多筆訂單')
  const productIds = new Set(data.products.map((p) => p.id))
  return items.map((raw: Partial<OrderItem>) => {
    if (raw.productId !== null && !productIds.has(String(raw.productId)))
      throw new ServiceError(400, '品項對應的商品不存在')
    const qty = Number(raw.qty)
    if (!Number.isFinite(qty) || qty <= 0 || qty > 9999) throw new ServiceError(400, '數量必須大於 0')
    if (!Array.isArray(raw.options)) throw new ServiceError(400, '處理方式格式錯誤')
    return {
      productId: raw.productId ?? null,
      rawName: requireText(raw.rawName, '品名', 20),
      qty,
      unit: validateUnit(raw.unit),
      options: raw.options.slice(0, 10).map((o) => requireText(o, '處理方式', 20)),
      raw: requireText(raw.raw, '原始文字', 60, false),
    }
  })
}

export const createOrder = (stallId: string, input: Partial<OrderInput>): Order => {
  const data = stall(stallId)
  const date = requireText(input.date, '日期', 10)
  if (!DATE_PATTERN.test(date)) throw new ServiceError(400, '日期格式錯誤')
  const customerName = requireText(input.customerName, '客人稱呼', 20, false)
  const items = validateItems(data, input.items)

  // 有寫客人但客戶清單裡沒有：自動建立，之後可以到「客戶管理」補資料
  let customerId: string | null = null
  if (input.customerId) customerId = findOwned<Customer>(stallId, 'customers', input.customerId).id
  else if (customerName) {
    const existing = data.customers.find((c) => c.name === customerName)
    customerId = existing?.id ?? createCustomer(stallId, { name: customerName }).id
  }

  const order: Order = {
    id: nextId(data, 'o'),
    date,
    customerId,
    customerName,
    raw: requireText(input.raw, '訂單內容', 300),
    items,
    note: requireText(input.note, '備註', 100, false),
    status: 'pending',
    createdAt: new Date().toISOString(),
  }
  data.orders.push(order)
  saveDb()
  return order
}

export const updateOrder = (stallId: string, id: string, input: Partial<Order>): Order => {
  const data = stall(stallId)
  const order = findOwned<Order>(stallId, 'orders', id)
  if (input.status !== undefined) {
    if (input.status !== 'pending' && input.status !== 'done') throw new ServiceError(400, '狀態不正確')
    order.status = input.status
  }
  if (input.note !== undefined) order.note = requireText(input.note, '備註', 100, false)
  if (input.items !== undefined) order.items = validateItems(data, input.items)
  saveDb()
  return order
}

export const deleteOrder = (stallId: string, id: string): void => {
  const data = stall(stallId)
  findOwned<Order>(stallId, 'orders', id)
  data.orders = data.orders.filter((o) => o.id !== id)
  saveDb()
}

/** 把同樣寫法、還沒對應的品項，一次套用到某商品（例如把「鹽光」對應到某商品） */
export const relinkItems = (stallId: string, rawName: unknown, productId: unknown): number => {
  const data = stall(stallId)
  const name = requireText(rawName, '品名', 20)
  const product = findOwned<Product>(stallId, 'products', String(productId))
  let count = 0
  for (const order of data.orders) {
    for (const item of order.items) {
      if (item.productId === null && normalizeName(item.rawName) === normalizeName(name)) {
        item.productId = product.id
        count += 1
      }
    }
  }
  saveDb()
  return count
}

export interface DailyStats {
  date: string
  orderCount: number
  lines: StatLine[]
  unmatchedCount: number
}

export const dailyStats = (stallId: string, date: string | null): DailyStats => {
  if (!date || !DATE_PATTERN.test(date)) throw new ServiceError(400, '日期格式錯誤')
  const orders = listOrders(stallId, date)
  const lines = aggregateOrders(orders, stall(stallId).products)
  return {
    date,
    orderCount: orders.length,
    lines,
    unmatchedCount: lines.filter((l) => l.productId === null).length,
  }
}

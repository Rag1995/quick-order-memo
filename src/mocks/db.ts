import type { Customer, Order, Product, StockMovement } from '@/types'
import { today } from '@/utils/stats'

import { seedCustomers, seedMovements, seedOrders, seedProducts } from './seed'

/**
 * 模擬後端資料庫。
 * 資料依攤位（stallId）隔離；瀏覽器中存在 localStorage，重新整理後仍保留。
 * 正式版應由真正的後端與資料庫取代。
 */
export interface StallData {
  products: Product[]
  customers: Customer[]
  orders: Order[]
  movements: StockMovement[]
  seq: number
}

export type Db = Record<string, StallData>

const STORAGE_KEY = 'qom:mock-db:v1'

export const createSeedDb = (date = today()): Db => {
  const productsA = seedProducts()
  const productsB = seedProducts()
  return {
    'stall-a': {
      products: productsA,
      customers: seedCustomers(),
      orders: seedOrders(date, productsA),
      movements: seedMovements(date, productsA),
      seq: 1000,
    },
    // 另一個攤位的資料，用來示範「不能讀取別人的資料」
    'stall-b': {
      products: productsB,
      customers: [{ id: 'c90', name: 'B 攤的客人', phone: '0900-000-990', location: '', note: '' }],
      orders: seedOrders(date, productsB)
        .slice(0, 1)
        .map((o) => ({ ...o, id: 'o-b-001', customerName: 'B 攤的客人' })),
      movements: [],
      seq: 1000,
    },
  }
}

/** 舊版資料（還沒有庫存功能時存下的）補上新欄位 */
const migrate = (data: Db) => {
  for (const stall of Object.values(data)) {
    stall.movements ??= []
    for (const p of stall.products) p.stock ??= 0
  }
}

const hasStorage = () => typeof localStorage !== 'undefined'

let db: Db | null = null

export const getDb = (): Db => {
  if (db) return db
  if (hasStorage()) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) db = JSON.parse(saved) as Db
    } catch {
      db = null
    }
  }
  db ??= createSeedDb()
  migrate(db)
  return db
}

export const saveDb = (): void => {
  if (!db || !hasStorage()) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
  } catch {
    // 儲存空間滿了或被停用時，維持記憶體中的資料
  }
}

/** 重設為示範資料（測試與「重設資料」按鈕使用） */
export const resetDb = (next?: Db): void => {
  db = next ?? createSeedDb()
  saveDb()
}

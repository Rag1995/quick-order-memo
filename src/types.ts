/** 計量單位：尾（條）、斤、片、元（依金額賣）、盒、份、顆 */
export const UNITS = ['尾', '斤', '片', '元', '盒', '份', '顆'] as const
export type Unit = (typeof UNITS)[number]

export interface Product {
  id: string
  /** 標準品名，統計時以此為準 */
  name: string
  /** 沒寫單位時的預設單位 */
  defaultUnit: Unit
  /** 同一品項的其他寫法，例如「吳」→ 吳郭魚 */
  aliases: string[]
  /**
   * 現有庫存，以 defaultUnit 計算。
   * 只能透過庫存異動（進貨、盤點、出貨）改變，不能直接修改，才能留下紀錄。
   */
  stock: number
}

/** in 進貨、adjust 盤點修正、out 出貨扣除、return 取消出貨加回 */
export type MovementType = 'in' | 'adjust' | 'out' | 'return'

export interface StockMovement {
  id: string
  productId: string
  type: MovementType
  /** 變動量，正數為增加、負數為減少 */
  qty: number
  /** 異動後的庫存 */
  balance: number
  note: string
  /** 出貨扣除時對應的訂單 */
  orderId: string | null
  createdAt: string
}

/** 訂單出貨／取消出貨時，實際變動的庫存（給畫面顯示用） */
export interface StockChange {
  productId: string
  name: string
  qty: number
  unit: Unit
}

export type OrderUpdateResult = Order & { stockChanges: StockChange[] }

export interface InventoryLine {
  productId: string
  name: string
  unit: Unit
  /** 預設單位是「元」時無法追蹤數量 */
  tracked: boolean
  stock: number
  /** 當天還沒送出的訂單需求量 */
  pending: number
  /** stock − pending，負數代表不夠 */
  remaining: number
  /** 當天待出訂單中，單位跟預設單位不同、無法換算的品項數 */
  unconvertible: number
}

export interface Customer {
  id: string
  /** 暱稱或稱呼，例如「陳姐」 */
  name: string
  phone: string
  /** 送貨地點 */
  location: string
  /** 送貨時間或其他固定備註，例如「7:00 前」 */
  note: string
}

export interface OrderItem {
  /** 對應到的商品；null 代表還沒確認是哪個商品 */
  productId: string | null
  /** 使用者實際寫的名稱 */
  rawName: string
  qty: number
  unit: Unit
  /** 處理方式，例如 無刺、切半 */
  options: string[]
  /** 這一段原始文字 */
  raw: string
}

export type OrderStatus = 'pending' | 'done'

export interface Order {
  id: string
  /** 營業日，YYYY-MM-DD */
  date: string
  customerId: string | null
  /** 下單當下的客人稱呼（快照） */
  customerName: string
  /** 原始輸入，保留下來方便對照 */
  raw: string
  items: OrderItem[]
  /** 地點、時間等備註 */
  note: string
  status: OrderStatus
  createdAt: string
}

export type OrderInput = Pick<Order, 'date' | 'customerName' | 'raw' | 'items' | 'note'> & {
  customerId?: string | null
}

export interface StatLine {
  productId: string | null
  name: string
  unit: Unit
  total: number
  /** 依處理方式細分，key 為「無刺」「切半」或「一般」 */
  breakdown: Record<string, number>
  orderCount: number
}

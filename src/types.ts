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

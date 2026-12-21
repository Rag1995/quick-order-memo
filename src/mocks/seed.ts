import type { Customer, Order, Product, StockMovement } from '@/types'
import { parseOrderText } from '@/utils/parser'

/**
 * 示範用假資料。
 * 品項與寫法參考攤商實際的記單「格式」，但客人、電話、地點全部為虛構，
 * 不包含任何真實個資。
 *
 * 預設單位中標示「假設」的部分尚待與攤商確認。
 */
export const seedProducts = (): Product[] => {
  // [品名, 預設單位, 常用寫法, 早上進貨量]
  const list: [string, Product['defaultUnit'], string[], number][] = [
    ['鱸魚', '尾', [], 15],
    ['吳郭魚', '尾', ['吳'], 3],
    ['午仔魚', '尾', ['午', '午仔'], 6],
    ['鯖魚', '尾', [], 5],
    ['石斑', '尾', [], 2],
    ['虎斑', '尾', [], 4],
    ['肉魚', '尾', [], 6],
    ['龍膽石斑', '元', ['龍膽', '龍'], 0], // 假設：沒寫單位時以金額計
    ['蛤蜊', '元', ['蛤'], 0], // 假設：沒寫單位時以金額計
    ['中卷', '尾', ['卷'], 3], // 假設：「卷」指中卷
    ['蝦子', '斤', ['蝦'], 3],
    ['蝦排', '片', ['排'], 10],
    ['虱目魚肚', '片', ['魚肚'], 6],
    ['土魠', '片', [], 5],
    ['鮭魚', '片', [], 4],
    ['鱈魚', '片', [], 4],
    ['鯛魚片', '片', [], 10],
    ['鱈魚丸', '斤', [], 3],
  ]
  return list.map(([name, defaultUnit, aliases, stock], i) => ({
    id: `p${String(i + 1).padStart(2, '0')}`,
    name,
    defaultUnit,
    aliases,
    stock,
  }))
}

export const seedCustomers = (): Customer[] => {
  return [
    { id: 'c01', name: '陳姐', phone: '0900-000-101', location: '市場口第一間', note: '7:00 前要拿' },
    { id: 'c02', name: '阿明', phone: '0900-000-102', location: '公園旁大樓管理室', note: '' },
    { id: 'c03', name: '麵店老闆', phone: '0900-000-103', location: '轉角麵店', note: '8:00 後' },
    { id: 'c04', name: '林小姐', phone: '0900-000-104', location: '巷口便利商店', note: '' },
    { id: 'c05', name: '王老師', phone: '', location: '', note: '週六取貨' },
  ]
}

/** 今天的示範訂單：故意混用寫法與單位，用來展示解析與統計 */
export const seedOrders = (date: string, products: Product[]): Order[] => {
  const raw: [string, string, string, string][] = [
    ['c01', '陳姐', '鱸魚2無刺 卷2 蝦子1 播 排6', '6:45 前送到'],
    ['c02', '阿明', '鱸魚2無刺 一片肉對切 肉魚4 午仔2', '管理室代收'],
    ['c03', '麵店老闆', '鱸魚3無刺 午1', '8:00 後'],
    ['c04', '林小姐', '卷2 鱸魚1 蛤100', ''],
    ['c05', '王老師', '吳郭魚1 蝦子1 播 蛤2斤 鯖魚2', ''],
    ['', '早市客', '鯖魚差1 鱸魚2 午4 石斑3 吳3 鹽光4', '7:30'],
  ]
  return raw.map(([customerId, customerName, text, note], i) => ({
    id: `o${String(i + 1).padStart(3, '0')}`,
    date,
    customerId: customerId || null,
    customerName,
    raw: text,
    items: parseOrderText(text, products).items,
    note,
    status: 'pending',
    createdAt: new Date(Date.parse(`${date}T05:00:00`) + i * 60_000).toISOString(),
  }))
}

/** 早上進貨的異動紀錄，跟 seedProducts 的庫存一致 */
export const seedMovements = (date: string, products: Product[]): StockMovement[] =>
  products
    .filter((p) => p.stock > 0)
    .map((p, i) => ({
      id: `m${String(i + 1).padStart(3, '0')}`,
      productId: p.id,
      type: 'in',
      qty: p.stock,
      balance: p.stock,
      note: '早上進貨（示範資料）',
      orderId: null,
      createdAt: new Date(Date.parse(`${date}T04:00:00`)).toISOString(),
    }))

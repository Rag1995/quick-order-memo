import type { Customer, Order, Product } from '@/types'
import { parseOrderText } from '@/utils/parser'

/**
 * 示範用假資料。
 * 品項與寫法參考攤商實際的記單「格式」，但客人、電話、地點全部為虛構，
 * 不包含任何真實個資。
 *
 * 預設單位中標示「假設」的部分尚待與攤商確認。
 */
export const seedProducts = (): Product[] => {
  const list: [string, Product['defaultUnit'], string[]][] = [
    ['鱸魚', '尾', []],
    ['吳郭魚', '尾', ['吳']],
    ['午仔魚', '尾', ['午', '午仔']],
    ['鯖魚', '尾', []],
    ['石斑', '尾', []],
    ['虎斑', '尾', []],
    ['肉魚', '尾', []],
    ['龍膽石斑', '元', ['龍膽', '龍']], // 假設：沒寫單位時以金額計
    ['蛤蜊', '元', ['蛤']], // 假設：沒寫單位時以金額計
    ['中卷', '尾', ['卷']], // 假設：「卷」指中卷
    ['蝦子', '斤', ['蝦']],
    ['蝦排', '片', ['排']],
    ['虱目魚肚', '片', ['魚肚']],
    ['土魠', '片', []],
    ['鮭魚', '片', []],
    ['鱈魚', '片', []],
    ['鯛魚片', '片', []],
    ['鱈魚丸', '斤', []],
  ]
  return list.map(([name, defaultUnit, aliases], i) => ({
    id: `p${String(i + 1).padStart(2, '0')}`,
    name,
    defaultUnit,
    aliases,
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

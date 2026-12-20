import type { Order, Product, StatLine } from '@/types'

export const PLAIN_OPTION = '一般'

/**
 * 依「商品＋單位」加總當天訂單。
 * 單位不同的不硬加在一起（例如蛤蜊「100 元」和「2 斤」），分成兩行顯示，
 * 讓攤商自己判斷，避免統計出錯。
 */
export const aggregateOrders = (orders: Order[], products: Product[]): StatLine[] => {
  const byId = new Map(products.map((p) => [p.id, p]))
  const lines = new Map<string, StatLine>()

  for (const order of orders) {
    for (const item of order.items) {
      const product = item.productId ? byId.get(item.productId) : undefined
      const name = product?.name ?? item.rawName
      const key = `${item.productId ?? `?${item.rawName}`}|${item.unit}`
      const line =
        lines.get(key) ??
        ({ productId: item.productId, name, unit: item.unit, total: 0, breakdown: {}, orderCount: 0 } as StatLine)
      line.total += item.qty
      line.orderCount += 1
      const optionKey = item.options.length ? item.options.join('、') : PLAIN_OPTION
      line.breakdown[optionKey] = (line.breakdown[optionKey] ?? 0) + item.qty
      lines.set(key, line)
    }
  }

  // 同一商品不同單位的幾行要排在一起，所以先算每個商品的總單數
  const productOrders = new Map<string, number>()
  for (const l of lines.values()) productOrders.set(l.name, (productOrders.get(l.name) ?? 0) + l.orderCount)

  return [...lines.values()].sort((a, b) => {
    // 未對應的品項排最後，其餘依單數多到少
    if ((a.productId === null) !== (b.productId === null)) return a.productId === null ? 1 : -1
    return (
      productOrders.get(b.name)! - productOrders.get(a.name)! ||
      a.name.localeCompare(b.name, 'zh-Hant') ||
      b.orderCount - a.orderCount
    )
  })
}

/** 從備註抓出第一個時間（例如「6:45 前」），換算成分鐘；找不到回傳 null */
export const extractTime = (note: string): number | null => {
  const match = /(\d{1,2})[:：](\d{2})/.exec(note)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h > 23 || m > 59) return null
  return h * 60 + m
}

/** 送貨清單：有時間的依時間排序，沒寫時間的排在後面 */
export const sortByDeliveryTime = (orders: Order[]): Order[] => {
  return [...orders].sort((a, b) => {
    const ta = extractTime(a.note)
    const tb = extractTime(b.note)
    if (ta === null && tb === null) return a.createdAt.localeCompare(b.createdAt)
    if (ta === null) return 1
    if (tb === null) return -1
    return ta - tb
  })
}

export const formatQty = (qty: number): string => {
  return Number.isInteger(qty) ? String(qty) : qty.toFixed(1).replace(/\.0$/, '')
}

/** 電話只露出末三碼 */
export const maskPhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 6) return phone ? '***' : ''
  return `${digits.slice(0, 2)}**-***-${digits.slice(-3)}`
}

export const today = (): string => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

import type { OrderItem, Product } from '@/types'

import { formatQty } from './stats'

/** 品項顯示文字，例如「鱸魚 2尾（無刺）」 */
export const itemLabel = (item: OrderItem, byId: Map<string, Product>): string => {
  const name = (item.productId && byId.get(item.productId)?.name) || item.rawName
  const opts = item.options.length ? `（${item.options.join('、')}）` : ''
  return `${name} ${formatQty(item.qty)}${item.unit}${opts}`
}

export const shiftDate = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00`)
  d.setDate(d.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

export const dateLabel = (date: string): string => {
  const d = new Date(`${date}T00:00:00`)
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEKDAYS[d.getDay()]}）`
}

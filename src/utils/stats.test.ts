import { describe, expect, it } from 'vitest'

import { seedProducts } from '@/mocks/seed'
import type { Order } from '@/types'

import { parseOrderText } from './parser'
import { aggregateOrders, extractTime, maskPhone, sortByDeliveryTime } from './stats'

const products = seedProducts()

const order = (id: string, raw: string, note = ''): Order => {
  return {
    id,
    date: '2026-12-21',
    customerId: null,
    customerName: '',
    raw,
    items: parseOrderText(raw, products).items,
    note,
    status: 'pending',
    createdAt: `2026-12-21T05:0${id}:00.000Z`,
  }
}

describe('aggregateOrders', () => {
  const lines = aggregateOrders(
    [order('1', '鱸魚2無刺 蛤100'), order('2', '鱸魚3無刺 吳1'), order('3', '鱸魚1 蛤2斤 鹽光4')],
    products,
  )

  it('同一商品跨訂單加總，並依處理方式細分', () => {
    const bass = lines.find((l) => l.name === '鱸魚')!
    expect(bass.total).toBe(6)
    expect(bass.breakdown).toEqual({ 無刺: 5, 一般: 1 })
  })

  it('單位不同不硬加，分成兩行', () => {
    const clam = lines.filter((l) => l.name === '蛤蜊')
    expect(clam.map((l) => [l.total, l.unit])).toEqual(
      expect.arrayContaining([
        [100, '元'],
        [2, '斤'],
      ]),
    )
  })

  it('同一商品不同單位的兩行排在一起', () => {
    const names = lines.map((l) => l.name)
    const first = names.indexOf('蛤蜊')
    expect(names[first + 1]).toBe('蛤蜊')
  })

  it('未對應的品項排在最後', () => {
    expect(lines.at(-1)).toMatchObject({ productId: null, name: '鹽光' })
  })
})

describe('送貨時間', () => {
  it('從備註抓時間', () => {
    expect(extractTime('6:45 前送到')).toBe(405)
    expect(extractTime('8：00後')).toBe(480)
    expect(extractTime('管理室代收')).toBeNull()
  })

  it('有時間的依時間排序，沒時間的在後面', () => {
    const sorted = sortByDeliveryTime([
      order('1', '鱸魚1'),
      order('2', '鱸魚1', '8:00 後'),
      order('3', '鱸魚1', '6:45'),
    ])
    expect(sorted.map((o) => o.id)).toEqual(['3', '2', '1'])
  })
})

describe('maskPhone', () => {
  it('只露出前兩碼與末三碼', () => {
    expect(maskPhone('0912-345-678')).toBe('09**-***-678')
    expect(maskPhone('')).toBe('')
  })
})

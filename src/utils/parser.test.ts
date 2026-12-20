import { describe, expect, it } from 'vitest'

import { seedProducts } from '@/mocks/seed'

import { applyProductToItems, parseChineseNumber, parseOrderText, SHORTAGE_OPTION, tokenize } from './parser'

const products = seedProducts()
const nameOf = (id: string | null) => products.find((p) => p.id === id)?.name ?? null

/** 簡化輸出，方便比對 */
const parse = (text: string) => {
  return parseOrderText(text, products).items.map((i) => ({
    name: nameOf(i.productId) ?? `?${i.rawName}`,
    qty: i.qty,
    unit: i.unit,
    options: i.options,
  }))
}

describe('parseChineseNumber', () => {
  it.each([
    ['一', 1],
    ['兩', 2],
    ['十', 10],
    ['十二', 12],
    ['二十', 20],
    ['半', 0.5],
    ['一半', 1.5],
    ['3', 3],
    ['一百', 100],
    ['一百五', 150],
    ['一百零五', 105],
    ['兩百二十', 220],
  ])('%s → %d', (text, expected) => {
    expect(parseChineseNumber(text)).toBe(expected)
  })
})

describe('tokenize', () => {
  it('去掉條列編號並拆開括號裡的處理方式', () => {
    expect(tokenize('1、鱸魚*4（要片）\n2、鯖魚*3')).toEqual(['鱸魚*4', '要片', '鯖魚*3'])
  })

  it('全形數字轉半形', () => {
    expect(tokenize('鱸魚２')).toEqual(['鱸魚2'])
  })
})

describe('parseOrderText', () => {
  it('品名＋數量＋處理方式', () => {
    expect(parse('鱸魚2無刺')).toEqual([{ name: '鱸魚', qty: 2, unit: '尾', options: ['無刺'] }])
  })

  it('別名對應到標準品名：吳 → 吳郭魚、午 → 午仔魚', () => {
    expect(parse('吳3 午1 午仔2').map((i) => i.name)).toEqual(['吳郭魚', '午仔魚', '午仔魚'])
  })

  it('沒寫單位時用商品預設單位，有寫就用寫的', () => {
    expect(parse('蛤100 蛤2斤')).toEqual([
      { name: '蛤蜊', qty: 100, unit: '元', options: [] },
      { name: '蛤蜊', qty: 2, unit: '斤', options: [] },
    ])
  })

  it('單獨的處理方式掛到前一個品項', () => {
    expect(parse('鱸魚2無刺 一片肉對切 肉魚4')).toEqual([
      { name: '鱸魚', qty: 2, unit: '尾', options: ['無刺', '一片肉對切'] },
      { name: '肉魚', qty: 4, unit: '尾', options: [] },
    ])
  })

  it('「切半」不會被誤認成數量 0.5 的品項', () => {
    expect(parse('吳2 切半')).toEqual([{ name: '吳郭魚', qty: 2, unit: '尾', options: ['切半'] }])
  })

  it('多個處理方式依原本順序保留', () => {
    expect(parse('鱸魚2大隻無刺')[0]!.options).toEqual(['大隻', '無刺'])
    expect(parse('鱸魚1 魚肚3 骨頭不要')[1]).toEqual({ name: '虱目魚肚', qty: 3, unit: '片', options: ['骨頭不要'] })
  })

  it('中文數字與星號', () => {
    expect(parse('鱈魚丸一斤 鮭魚*2片')).toEqual([
      { name: '鱈魚丸', qty: 1, unit: '斤', options: [] },
      { name: '鮭魚', qty: 2, unit: '片', options: [] },
    ])
  })

  it('「一夜乾」是處理方式，不是數量', () => {
    expect(parse('午1一夜乾')).toEqual([{ name: '午仔魚', qty: 1, unit: '尾', options: ['一夜乾'] }])
  })

  it('「差1」標記為欠貨待補', () => {
    expect(parse('鯖魚差1')).toEqual([{ name: '鯖魚', qty: 1, unit: '尾', options: [SHORTAGE_OPTION] }])
  })

  it('語音輸入的口語寫法：兩條、一百塊、全形標點', () => {
    expect(parse('鱸魚兩條無刺，午仔魚一條，蛤蜊一百塊。')).toEqual([
      { name: '鱸魚', qty: 2, unit: '尾', options: ['無刺'] },
      { name: '午仔魚', qty: 1, unit: '尾', options: [] },
      { name: '蛤蜊', qty: 100, unit: '元', options: [] },
    ])
  })

  it('語音聽錯的同音字（五仔）保留原文，交給使用者對應成別名', () => {
    expect(parseOrderText('五仔一條', products).items[0]).toMatchObject({ productId: null, rawName: '五仔', qty: 1 })
  })

  it('認不出的品名保留原文，等使用者確認，不自動猜', () => {
    const items = parseOrderText('鹽光4', products).items
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ productId: null, rawName: '鹽光', qty: 4 })
  })

  it('開頭沒有數量的片段放進 leftovers', () => {
    expect(parseOrderText('俠 土魠1', products).leftovers).toEqual(['俠'])
  })

  it('確認對應後，同樣寫法的品項一起套用並改用預設單位', () => {
    const { items } = parseOrderText('龍貝4 鱸魚1 龍貝2斤', products)
    const target = products.find((p) => p.name === '蝦子')!
    const next = applyProductToItems(items, '龍貝', target)
    expect(next.map((i) => [i.productId, i.unit])).toEqual([
      [target.id, '斤'],
      [products.find((p) => p.name === '鱸魚')!.id, '尾'],
      [target.id, '斤'],
    ])
  })
})

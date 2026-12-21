import { beforeEach, describe, expect, it } from 'vitest'

import { createSeedDb, resetDb } from './db'
import * as service from './service'

const A = 'stall-a'

const expectError = (fn: () => unknown, status: number) => {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(service.ServiceError)
    expect((error as service.ServiceError).status).toBe(status)
    return
  }
  throw new Error(`預期回傳 ${status}，但沒有發生錯誤`)
}

beforeEach(() => resetDb(createSeedDb('2026-12-21')))

describe('身分驗證與越權存取', () => {
  it('沒有 token 回 401', () => {
    expectError(() => service.authenticate(null), 401)
    expectError(() => service.authenticate('Bearer fake'), 401)
  })

  it('A 攤讀取 B 攤的訂單回 403', () => {
    expectError(() => service.getOrder(A, 'o-b-001'), 403)
  })

  it('A 攤不能刪除 B 攤的訂單，B 攤資料不受影響', () => {
    expectError(() => service.deleteOrder(A, 'o-b-001'), 403)
    expect(service.getOrder('stall-b', 'o-b-001')).toBeTruthy()
  })

  it('不存在的資料回 404', () => {
    expectError(() => service.getOrder(A, 'nope'), 404)
  })
})

describe('後端驗證（不依賴前端）', () => {
  const item = { productId: 'p01', rawName: '鱸魚', qty: 1, unit: '尾', options: [], raw: '鱸魚1' }

  it('沒有品項的訂單被拒絕', () => {
    expectError(() => service.createOrder(A, { date: '2026-12-21', raw: '鱸魚', items: [] }), 400)
  })

  it('數量為 0 或負數被拒絕', () => {
    expectError(
      () => service.createOrder(A, { date: '2026-12-21', raw: 'x', items: [{ ...item, qty: -1 }] as never }),
      400,
    )
  })

  it('不能指定別的攤位不存在的商品', () => {
    expectError(
      () => service.createOrder(A, { date: '2026-12-21', raw: 'x', items: [{ ...item, productId: 'p999' }] as never }),
      400,
    )
  })

  it('別名不能和其他商品重複', () => {
    // 「午」已經是午仔魚的別名
    expectError(() => service.addAlias(A, 'p01', '午'), 409)
  })

  it('新客人自動建立到客戶清單', () => {
    const order = service.createOrder(A, {
      date: '2026-12-21',
      customerName: '新客人',
      raw: '鱸魚1',
      items: [item] as never,
      note: '',
    })
    expect(order.customerId).toBeTruthy()
    expect(service.listCustomers(A).some((c) => c.name === '新客人')).toBe(true)
  })
})

describe('每日統計', () => {
  it('回傳未對應品項數量', () => {
    const stats = service.dailyStats(A, '2026-12-21')
    expect(stats.orderCount).toBe(6)
    expect(stats.unmatchedCount).toBe(1) // 鹽光
  })

  it('補上對應後，未對應數量歸零', () => {
    const p = service.createProduct(A, { name: '鹽光魚', defaultUnit: '尾' })
    expect(service.relinkItems(A, '鹽光', p.id)).toBe(1)
    expect(service.dailyStats(A, '2026-12-21').unmatchedCount).toBe(0)
  })
})

describe('庫存', () => {
  const DATE = '2026-12-21'
  const line = (productId: string) => service.inventory(A, DATE).find((l) => l.productId === productId)!

  it('現有庫存扣掉當天待出貨的需求，不夠的排最前面', () => {
    const lines = service.inventory(A, DATE)
    const bass = line('p01') // 鱸魚：進貨 15，示範訂單共要 10 尾
    expect(bass).toMatchObject({ stock: 15, pending: 10, remaining: 5 })
    expect(lines[0]!.remaining).toBeLessThan(0)
  })

  it('以金額計的商品不追蹤，排在最後', () => {
    const lines = service.inventory(A, DATE)
    expect(lines.at(-1)!.tracked).toBe(false)
    expectError(() => service.changeStock(A, 'p09', { type: 'in', qty: 5 }), 400) // 蛤蜊（元）
  })

  it('進貨增加庫存，並留下異動紀錄', () => {
    service.changeStock(A, 'p01', { type: 'in', qty: 5, note: '第二批' })
    expect(line('p01').stock).toBe(20)
    expect(service.listMovements(A, 'p01')[0]).toMatchObject({ type: 'in', qty: 5, balance: 20, note: '第二批' })
  })

  it('盤點直接修正成實際數量，紀錄差額', () => {
    service.changeStock(A, 'p01', { type: 'adjust', qty: 12 })
    expect(line('p01').stock).toBe(12)
    expect(service.listMovements(A, 'p01')[0]).toMatchObject({ type: 'adjust', qty: -3, balance: 12 })
  })

  it('進貨數量不合理會被拒絕', () => {
    expectError(() => service.changeStock(A, 'p01', { type: 'in', qty: 0 }), 400)
    expectError(() => service.changeStock(A, 'p01', { type: 'in', qty: -1 }), 400)
    expectError(() => service.changeStock(A, 'p01', { type: 'adjust', qty: Number.NaN }), 400)
  })

  it('不能直接用 PATCH 修改庫存，必須透過異動', () => {
    service.updateProduct(A, 'p01', { stock: 999 } as never)
    expect(line('p01').stock).toBe(15)
  })

  it('出貨扣庫存、取消出貨加回，單位不同的不扣', () => {
    // o004 林小姐：卷2 鱸魚1 蛤100（蛤蜊以金額計，不扣）
    service.updateOrder(A, 'o004', { status: 'done' })
    expect(line('p01')).toMatchObject({ stock: 14, pending: 9 })
    expect(line('p10').stock).toBe(1) // 中卷 3 − 2
    service.updateOrder(A, 'o004', { status: 'pending' })
    expect(line('p01').stock).toBe(15)
    expect(
      service
        .listMovements(A, 'p01')
        .slice(0, 2)
        .map((m) => m.type),
    ).toEqual(['return', 'out'])
  })

  it('已出貨的訂單不能改品項；刪除時把庫存加回', () => {
    service.updateOrder(A, 'o004', { status: 'done' })
    expectError(() => service.updateOrder(A, 'o004', { items: [] }), 409)
    service.deleteOrder(A, 'o004')
    expect(line('p01').stock).toBe(15)
  })

  it('不能查看或修改別攤的庫存', () => {
    resetDb(createSeedDb(DATE))
    const otherProductId = 'p-b'
    const db = createSeedDb(DATE)
    db['stall-b']!.products.push({ id: otherProductId, name: 'B 攤商品', defaultUnit: '尾', aliases: [], stock: 3 })
    resetDb(db)
    expectError(() => service.changeStock(A, otherProductId, { type: 'in', qty: 1 }), 403)
    expectError(() => service.listMovements(A, otherProductId), 403)
  })
})

describe('出貨回傳庫存變動', () => {
  it('打勾送達時回傳實際扣掉的品項，單位不同的不列入', () => {
    resetDb(createSeedDb('2026-12-21'))
    // o004 林小姐：卷2 鱸魚1 蛤100（蛤蜊以金額計，不扣）
    const result = service.updateOrder(A, 'o004', { status: 'done' })
    expect(result.stockChanges).toEqual([
      { productId: 'p10', name: '中卷', qty: -2, unit: '尾' },
      { productId: 'p01', name: '鱸魚', qty: -1, unit: '尾' },
    ])
    expect(service.updateOrder(A, 'o004', { status: 'pending' }).stockChanges.map((c) => c.qty)).toEqual([2, 1])
    expect(service.updateOrder(A, 'o004', { note: '改備註' }).stockChanges).toEqual([])
  })
})

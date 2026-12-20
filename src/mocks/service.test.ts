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

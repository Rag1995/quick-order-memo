import type { OrderItem, Product, Unit } from '@/types'

/**
 * 把攤商習慣的速記文字，例如「鱸魚2無刺 午1 蛤100」，拆成結構化的品項。
 *
 * 設計原則：
 * - 保留原本的輸入習慣，不強迫使用者改寫法
 * - 只做「完全符合」的品名／別名對應；相似名稱只給建議，交給人確認
 *   （例如中卷、小卷、透抽在市場上可能是不同東西，不能自動合併）
 */

/** 寫在數字後面的單位，對應到系統單位 */
const UNIT_WORDS: Record<string, Unit> = {
  尾: '尾',
  條: '尾',
  隻: '尾',
  斤: '斤',
  片: '片',
  塊錢: '元',
  塊: '元',
  元: '元',
  盒: '盒',
  份: '份',
  包: '份',
  顆: '顆',
  個: '顆',
}

/** 常見的處理方式。越長的放越前面，比對時優先吃長字 */
export const OPTION_KEYWORDS = [
  '一片肉對切',
  '趴著對切',
  '骨頭不要',
  '一夜乾',
  '去鱗',
  '去頭',
  '去殼',
  '剝殼',
  '去刺',
  '無刺',
  '切半',
  '對切',
  '切塊',
  '切片',
  '要片',
  '大隻',
  '小隻',
  '大尾',
  '小尾',
].sort((a, b) => b.length - a.length)

/** 寫在品名後面、代表欠貨待補的字，例如「鯖魚差1」 */
const SHORTAGE_SUFFIX = '差'
export const SHORTAGE_OPTION = '待補'

const CN_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
}

/** 中文數字轉成數值，處理攤位常見的 0～999 與「半」（語音輸入常出現「兩條」「一百五」） */
export const parseChineseNumber = (text: string): number | null => {
  if (text === '半') return 0.5
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text)
  if (text.endsWith('半')) {
    const base = parseChineseNumber(text.slice(0, -1))
    return base === null ? null : base + 0.5
  }
  if (text.includes('百')) {
    const [h, rest] = text.split('百')
    const hundreds = h === '' ? 1 : CN_DIGITS[h!]
    if (hundreds === undefined) return null
    if (!rest) return hundreds * 100
    // 「一百五」＝150、「一百零五」＝105、「一百二十」＝120
    if (rest.length === 1 && rest !== '十' && CN_DIGITS[rest] !== undefined)
      return hundreds * 100 + CN_DIGITS[rest]! * 10
    const tail = parseChineseNumber(rest.replace(/^零/, ''))
    return tail === null ? null : hundreds * 100 + tail
  }
  if (!/^[零一二兩三四五六七八九十]+$/.test(text)) return null
  if (!text.includes('十')) {
    return text.length === 1 ? (CN_DIGITS[text] ?? null) : null
  }
  const [tens, ones] = text.split('十')
  const t = tens === '' ? 1 : CN_DIGITS[tens!]
  const o = ones === '' ? 0 : CN_DIGITS[ones!]
  if (t === undefined || o === undefined) return null
  return t * 10 + o
}

/** 全形轉半形、統一符號 */
export const normalizeInput = (input: string): string => {
  return input
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[＊×]/g, '*')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[：]/g, ':')
    .replace(/\u3000/g, ' ')
}

export const normalizeName = (name: string): string => {
  return name.trim().toLowerCase()
}

/** 找出完全符合品名或別名的商品 */
export const findProduct = (name: string, products: Product[]): Product | null => {
  const key = normalizeName(name)
  if (!key) return null
  return (
    products.find((p) => normalizeName(p.name) === key) ??
    products.find((p) => p.aliases.some((a) => normalizeName(a) === key)) ??
    null
  )
}

/** 相似名稱的建議（不會自動套用） */
export const suggestProducts = (name: string, products: Product[], limit = 3): Product[] => {
  const key = normalizeName(name)
  if (!key) return []
  const scored = products
    .map((p) => {
      const names = [p.name, ...p.aliases].map(normalizeName)
      let score = 0
      for (const n of names) {
        if (n.includes(key) || key.includes(n)) score = Math.max(score, 2)
        else if ([...key].some((ch) => n.includes(ch))) score = Math.max(score, 1)
      }
      return { p, score }
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((s) => s.p)
}

/** 從字串裡抽出處理方式關鍵字，剩下抽不出來的原樣保留 */
const extractOptions = (text: string): string[] => {
  let rest = text.trim()
  if (!rest) return []
  const found: { index: number; word: string }[] = []
  for (const kw of OPTION_KEYWORDS) {
    let idx = rest.indexOf(kw)
    while (idx !== -1) {
      found.push({ index: idx, word: kw })
      rest = rest.slice(0, idx) + '\u0000'.repeat(kw.length) + rest.slice(idx + kw.length)
      idx = rest.indexOf(kw)
    }
  }
  const leftovers = rest
    .split('\u0000')
    .map((s) => s.trim())
    .filter(Boolean)
  for (const left of leftovers) {
    found.push({ index: rest.indexOf(left), word: left })
  }
  return found.sort((a, b) => a.index - b.index).map((f) => f.word)
}

const isOnlyOptions = (token: string): boolean => {
  let rest = token
  for (const kw of OPTION_KEYWORDS) rest = rest.split(kw).join('')
  return rest.trim() === '' && token.trim() !== ''
}

const NUMBER = String.raw`\d+(?:\.\d+)?|[零一二兩三四五六七八九十百]+半?|半`
const ITEM_PATTERN = new RegExp(String.raw`^(?<name>.+?)\*?(?<num>${NUMBER})(?<rest>.*)$`)

export interface ParseResult {
  items: OrderItem[]
  /** 不屬於任何品項的片段，例如開頭寫的客人名字 */
  leftovers: string[]
}

/** 把一段文字切成片段：換行、空白、標點；並去掉「1、」這種條列編號 */
export const tokenize = (input: string): string[] => {
  return normalizeInput(input)
    .split(/\n+/)
    .map((line) => line.replace(/^\s*\d+\s*[、.．)]\s*/, ''))
    .map((line) => line.replace(/\(([^)]*)\)/g, ' $1 '))
    .flatMap((line) => line.split(/[\s,，、;；。]+/))
    .map((t) => t.trim())
    .filter(Boolean)
}

export const parseOrderText = (input: string, products: Product[]): ParseResult => {
  const items: OrderItem[] = []
  const leftovers: string[] = []

  for (const token of tokenize(input)) {
    const last = items[items.length - 1]

    // 整段都是處理方式，例如「切半」「骨頭不要」，掛到前一個品項
    if (isOnlyOptions(token)) {
      if (last) last.options.push(...extractOptions(token))
      else leftovers.push(token)
      continue
    }

    const match = ITEM_PATTERN.exec(token)
    const name = match?.groups?.name?.trim() ?? ''
    const qty = match ? parseChineseNumber(match.groups!.num!) : null

    // 品名整段都是數字（例如單獨的「十二」）不算品項；「五仔一條」這種語音同音字仍保留
    if (!match || !name || qty === null || /^[零一二兩三四五六七八九十百半]+$/.test(name)) {
      // 沒有數量的片段：是已知商品就當作 1，否則當成前一個品項的備註
      const product = findProduct(token, products)
      if (product) {
        items.push({
          productId: product.id,
          rawName: token,
          qty: 1,
          unit: product.defaultUnit,
          options: [],
          raw: token,
        })
      } else if (last) {
        last.options.push(token)
      } else {
        leftovers.push(token)
      }
      continue
    }

    let rawName = name
    const options: string[] = []
    if (rawName.length > 1 && rawName.endsWith(SHORTAGE_SUFFIX)) {
      rawName = rawName.slice(0, -1)
      options.push(SHORTAGE_OPTION)
    }

    let rest = match.groups!.rest ?? ''
    let unit: Unit | null = null
    const unitWord = Object.keys(UNIT_WORDS).find((w) => rest.startsWith(w))
    if (unitWord) {
      unit = UNIT_WORDS[unitWord]!
      rest = rest.slice(unitWord.length)
    }
    options.push(...extractOptions(rest))

    const product = findProduct(rawName, products)
    items.push({
      productId: product?.id ?? null,
      rawName,
      qty,
      unit: unit ?? product?.defaultUnit ?? '尾',
      options,
      raw: token,
    })
  }

  return { items, leftovers }
}

/** 這段原始文字有沒有明確寫出單位，例如「蛤2斤」 */
export const explicitUnit = (raw: string): Unit | null => {
  const match = ITEM_PATTERN.exec(normalizeInput(raw))
  const rest = match?.groups?.rest ?? ''
  const word = Object.keys(UNIT_WORDS).find((w) => rest.startsWith(w))
  return word ? UNIT_WORDS[word]! : null
}

/** 使用者確認「這個寫法就是某商品」之後，重新套用到已解析的品項 */
export const applyProductToItems = (items: OrderItem[], rawName: string, product: Product): OrderItem[] => {
  return items.map((item) =>
    item.productId === null && normalizeName(item.rawName) === normalizeName(rawName)
      ? { ...item, productId: product.id, unit: explicitUnit(item.raw) ?? product.defaultUnit }
      : item,
  )
}

import { useProductsStore } from '@/stores/products'
import type { Product, Unit } from '@/types'

import { errorMessage } from './useAsync'
import { useToast } from './useToast'

/** 把一個寫法對應到商品（可選擇記住成別名），供記單與統計頁共用 */
export const useResolveProduct = () => {
  const products = useProductsStore()
  const { show } = useToast()
  const open = ref(false)
  const rawName = ref('')
  const busy = ref(false)
  let resolver: ((p: Product | null) => void) | null = null

  const ask = (name: string): Promise<Product | null> => {
    rawName.value = name
    open.value = true
    return new Promise((resolve) => (resolver = resolve))
  }

  const finish = (product: Product | null) => {
    open.value = false
    resolver?.(product)
    resolver = null
  }

  const rememberAlias = async (product: Product, remember: boolean) => {
    if (remember && product.name !== rawName.value) {
      return products.addAlias(product.id, rawName.value)
    }
    return product
  }

  const onPick = async ({ product, remember }: { product: Product; remember: boolean }) => {
    busy.value = true
    try {
      finish(await rememberAlias(product, remember))
      if (remember) show(`已記住：${rawName.value} → ${product.name}`, 'success')
    } catch (e) {
      show(errorMessage(e), 'error')
    } finally {
      busy.value = false
    }
  }

  const onCreate = async ({ name, unit, remember }: { name: string; unit: Unit; remember: boolean }) => {
    busy.value = true
    try {
      const product = await products.create({ name, defaultUnit: unit })
      finish(await rememberAlias(product, remember))
      show(`已新增商品「${name}」`, 'success')
    } catch (e) {
      show(errorMessage(e), 'error')
    } finally {
      busy.value = false
    }
  }

  return { open, rawName, busy, ask, onPick, onCreate, cancel: () => finish(null) }
}

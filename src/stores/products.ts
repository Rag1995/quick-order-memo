import { api } from '@/api/client'
import { errorMessage } from '@/composables/useAsync'
import type { Product } from '@/types'

export const useProductsStore = defineStore('products', () => {
  const items = ref<Product[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const loaded = ref(false)

  const load = async (force = false) => {
    if (loaded.value && !force) return
    loading.value = true
    error.value = null
    try {
      items.value = await api.products.list()
      loaded.value = true
    } catch (e) {
      error.value = errorMessage(e)
    } finally {
      loading.value = false
    }
  }

  const replace = (product: Product) => {
    const i = items.value.findIndex((p) => p.id === product.id)
    if (i === -1) items.value.push(product)
    else items.value[i] = product
  }

  const create = async (input: Pick<Product, 'name' | 'defaultUnit'>) => {
    const product = await api.products.create(input)
    replace(product)
    return product
  }

  const update = async (id: string, input: Partial<Product>) => {
    const product = await api.products.update(id, input)
    replace(product)
    return product
  }

  const addAlias = async (id: string, alias: string) => {
    const product = await api.products.addAlias(id, alias)
    replace(product)
    return product
  }

  const byId = computed(() => new Map(items.value.map((p) => [p.id, p])))

  return { items, loading, error, loaded, load, create, update, addAlias, byId }
})

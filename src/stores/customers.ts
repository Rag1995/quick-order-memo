import { api } from '@/api/client'
import { errorMessage } from '@/composables/useAsync'
import type { Customer } from '@/types'

export const useCustomersStore = defineStore('customers', () => {
  const items = ref<Customer[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const load = async () => {
    loading.value = true
    error.value = null
    try {
      items.value = await api.customers.list()
    } catch (e) {
      error.value = errorMessage(e)
    } finally {
      loading.value = false
    }
  }

  const save = async (input: Omit<Customer, 'id'>, id?: string) => {
    const customer = id ? await api.customers.update(id, input) : await api.customers.create(input)
    const i = items.value.findIndex((c) => c.id === customer.id)
    if (i === -1) items.value.push(customer)
    else items.value[i] = customer
    return customer
  }

  const remove = async (id: string) => {
    await api.customers.remove(id)
    items.value = items.value.filter((c) => c.id !== id)
  }

  return { items, loading, error, load, save, remove }
})

import { ApiError } from '@/api/client'

/** 包裝非同步請求的 loading / error 狀態 */
export const useAsync = <T, A extends unknown[]>(fn: (...args: A) => Promise<T>) => {
  const loading = ref(false)
  const error = ref<string | null>(null)
  const data = shallowRef<T | null>(null)

  const run = async (...args: A): Promise<T | null> => {
    loading.value = true
    error.value = null
    try {
      const result = await fn(...args)
      data.value = result
      return result
    } catch (e) {
      error.value = errorMessage(e)
      return null
    } finally {
      loading.value = false
    }
  }

  return { loading, error, data, run }
}

export const errorMessage = (e: unknown): string => {
  if (e instanceof ApiError) return e.message
  return '發生未預期的錯誤，請稍後再試'
}

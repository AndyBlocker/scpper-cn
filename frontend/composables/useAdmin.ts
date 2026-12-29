import type { FetchOptions } from 'ofetch'
import { getErrorMessage, getErrorStatus } from '~/utils/httpError'

export function useAdmin() {
  const { $bff } = useNuxtApp()
  const { user } = useAuth()
  const operator = user.value?.id
  const deny = inject<(message: string) => void>('admin-deny')
  const error = ref('')
  const notice = ref('')
  const busy = ref(false)
  const loading = ref(false)
  let run = 0
  let alive = true
  onBeforeUnmount(() => { alive = false; run++ })

  async function api<T>(url: string, options: FetchOptions<'json'> = {}): Promise<T> {
    if (!alive || !operator || user.value?.id !== operator) throw new Error('登录状态已变化')
    try {
      const data = await $bff<T>(url, { ...options, cache: 'no-store', retry: 0 })
      if (!alive || user.value?.id !== operator) throw new Error('登录状态已变化')
      return data as T
    } catch (err) {
      const code = getErrorStatus(err)
      if (alive && (code === 401 || code === 403 || getErrorMessage(err, '') === 'account_mismatch')) {
        deny?.(code === 403 ? '当前账号没有管理权限。' : '登录状态已变化，请重新验证。')
      }
      throw err
    }
  }
  function message(err: unknown) {
    const data = (err as { data?: { message?: string } })?.data
    const raw = data?.message || getErrorMessage(err, '请求失败，请稍后再试。')
    return getErrorStatus(err) === 500 || raw.includes('[GET]') || raw.length > 240 ? '服务暂时不可用，请稍后重试。' : raw
  }
  // Apply only the newest response, including when filters change mid-request.
  async function load<T>(fetch: () => Promise<T>, apply: (data: T) => void) {
    const seq = ++run
    loading.value = true
    error.value = ''
    try {
      const data = await fetch()
      if (run === seq) apply(data)
    } catch (err) {
      if (run === seq) error.value = message(err)
    } finally {
      if (run === seq) loading.value = false
    }
  }
  async function save(action: () => Promise<void>) {
    if (busy.value) return
    error.value = notice.value = ''
    busy.value = true
    try { await action() } catch (err) { error.value = message(err) } finally { busy.value = false }
  }
  return { api, load, save, message, busy, loading, notice, error }
}

<template>
  <div class="adm">
    <div v-if="!actor" class="ad-surface ad-empty" :role="accessError ? 'alert' : 'status'">
      <ShieldCheck :size="30" /><h1>管理中心</h1>
      <p>{{ accessError || '正在校验管理员权限…' }}</p>
      <NuxtLink v-if="status === 'unauthenticated'" class="ad-btn primary" to="/auth/login">前往登录</NuxtLink>
      <button v-else-if="accessError" class="ad-btn" @click="verify">重新验证</button>
    </div>
    <div v-else class="ad-shell">
      <aside class="ad-aside">
        <div class="ad-brand"><ShieldCheck :size="19" />管理中心</div>
        <nav aria-label="管理中心">
          <NuxtLink v-for="item in links" :key="item.to" :to="item.to" :class="{ selected: route.path === item.to }">
            <component :is="item.icon" :size="17" aria-hidden="true" />{{ item.label }}
          </NuxtLink>
        </nav>
        <div class="ad-operator">
          <span class="ad-dot"></span><span>{{ user?.displayName || '管理员' }}</span>
        </div>
      </aside>
      <div class="ad-content">
        <NuxtPage :key="actor" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Users, CalendarDays, ShieldCheck, BookOpenCheck, Layers } from 'lucide-vue-next'
import { getErrorStatus } from '~/utils/httpError'
import '~/assets/css/admin.css'

useHead({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
const route = useRoute()
const { user, status, fetchCurrentUser } = useAuth()
const { $bff } = useNuxtApp()
const actor = ref('')
const accessError = ref('')
const links = [
  { label: '账号管理', to: '/admin', icon: Users },
  { label: '内容管理', to: '/admin/moderation', icon: BookOpenCheck },
  { label: '活动月历', to: '/admin/events', icon: CalendarDays },
  { label: '抽卡管理', to: '/admin/gacha', icon: Layers }
]
let request = 0
let mounted = false
function deny(message: string) {
  request++
  actor.value = ''
  accessError.value = message
}
provide('admin-deny', deny)
async function verify() {
  const seq = ++request
  actor.value = accessError.value = ''
  try {
    await fetchCurrentUser()
    if (seq !== request) return
    const id = user.value?.id
    if (!id || status.value !== 'authenticated') return deny('请先登录管理员账号。')
    const result = await $bff<{ id: string; ok: boolean }>('/admin/session', { retry: 0, cache: 'no-store' })
    if (seq !== request) return
    if (!result.ok || result.id !== id || id !== user.value?.id) return deny('登录账号已切换，请重新验证。')
    actor.value = id
  } catch (err) {
    if (seq !== request) return
    const code = getErrorStatus(err)
    deny(code === 403 ? '当前账号没有管理权限。' : code === 401 ? '登录已过期，请重新登录。' : '暂时无法校验管理员权限，请重试。')
  }
}
watch(() => user.value?.id, (id, previous) => {
  if (mounted && previous && id !== previous) deny('登录账号已切换，请重新验证。')
}, { flush: 'sync' })
onMounted(() => { mounted = true; void verify() })
onBeforeUnmount(() => { mounted = false; request++ })
</script>

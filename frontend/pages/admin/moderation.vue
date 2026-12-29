<template>
  <main class="mx-auto max-w-5xl space-y-5 py-6 text-neutral-900 dark:text-neutral-100">
    <NuxtLink to="/admin" class="inline-flex items-center gap-1 text-sm text-neutral-500 hover:underline dark:text-neutral-400">
      <LucideIcon name="ChevronLeft" class="h-4 w-4" />管理中心
    </NuxtLink>
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold">内容隐藏规则</h1>
        <p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">管理站内公开内容。隐藏后保留原始数据和历史统计，可随时解除。</p>
      </div>
      <button v-if="authorized && !editing" class="primary" @click="openForm">
        <LucideIcon name="Plus" class="h-4 w-4" />新增规则
      </button>
    </header>

    <p v-if="notice" role="status" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{{ notice }}</p>
    <div v-if="error" role="alert" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
      {{ error }}
      <NuxtLink v-if="status === 'unauthenticated'" class="ml-2 underline" to="/auth/login">前往登录</NuxtLink>
      <button v-else-if="!authorized" class="ml-2 underline" @click="initialize">重试</button>
    </div>
    <p v-if="!authorized && !error" class="panel p-6 text-sm">正在校验管理员权限…</p>

    <template v-if="authorized">
      <form v-if="editing" class="panel space-y-5 p-5" @submit.prevent="submit">
        <div class="flex items-center justify-between">
          <h2 class="font-semibold">新增规则</h2>
          <button type="button" aria-label="关闭表单" :disabled="busy" @click="closeForm"><LucideIcon name="X" class="h-5 w-5" /></button>
        </div>
        <fieldset :disabled="busy" class="grid gap-2 sm:grid-cols-3">
          <legend class="sr-only">隐藏范围</legend>
          <label v-for="choice in choices" :key="choice.type" class="flex cursor-pointer items-start gap-2 rounded-lg border p-3"
            :class="type === choice.type ? 'border-[var(--g-accent)] bg-[var(--g-accent-soft)]' : 'border-neutral-200 dark:border-neutral-700'">
            <input v-model="type" class="mt-1 accent-[var(--g-accent)]" type="radio" name="scope" :value="choice.type">
            <span><strong class="text-sm">{{ choice.label }}</strong><span class="mt-1 block text-xs leading-5 text-neutral-600 dark:text-neutral-400">{{ choice.hint }}</span></span>
          </label>
        </fieldset>
        <div class="grid gap-4" :class="{ 'sm:grid-cols-2': type === 'REVISION' }">
          <label class="field">
            {{ type === 'USER_REVISION' ? 'Wikidot 用户 ID 或用户链接' : 'Wikidot 页面 ID 或页面链接' }}
            <input ref="targetField" v-model.trim="input" required :disabled="busy" class="control" autocomplete="off"
              :placeholder="type === 'USER_REVISION' ? '用户 ID 或 /user/…' : '页面 ID 或 /page/…'">
          </label>
          <label v-if="type === 'REVISION'" class="field">
            Wikidot 修订 ID
            <input v-model.trim="revision" required :disabled="busy" class="control" inputmode="numeric" placeholder="填写该页面的修订 ID">
          </label>
        </div>
        <label class="field">
          <span class="flex justify-between">管理原因 <span class="font-normal text-neutral-500">{{ reason.length }}/500</span></span>
          <textarea v-model="reason" required maxlength="500" :disabled="busy" class="control" rows="2" placeholder="简要说明处理原因，仅管理员可见" />
        </label>
        <div v-if="preview" role="status" class="space-y-1 rounded-lg border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          <p class="break-all font-semibold">{{ preview.label || '未命名' }} · #{{ targetId }}<template v-if="type === 'REVISION'"> · 修订 #{{ revision }}</template></p>
          <p>匹配 {{ preview.pages }} 个页面、{{ preview.revisions }} 条修订，已按修订 ID 去重，含已隐藏记录。</p>
          <p v-if="type === 'USER_REVISION'">该用户今后的修订也会隐藏，文章本身仍可访问。</p>
          <p v-else-if="type === 'PAGE'">确认后将从公开列表移除，详情及历史版本链接将返回 404。</p>
          <p v-else>将隐藏这条修订在所有版本中的记录及关联修订源码。</p>
        </div>
        <div class="flex justify-end gap-2">
          <button class="secondary" type="button" :disabled="busy" @click="closeForm">取消</button>
          <button class="primary" type="submit" :disabled="busy || !input || !reason.trim() || (type === 'REVISION' && !revision)">
            {{ busy ? '处理中…' : preview ? '确认隐藏' : '预览影响范围' }}
          </button>
        </div>
      </form>
      <section class="panel overflow-hidden" aria-label="规则记录">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 p-4 dark:border-neutral-800">
          <div class="inline-flex rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800">
            <button v-for="tab in tabs" :key="tab.value" class="rounded-md px-3 py-1.5 text-sm"
              :aria-pressed="state === tab.value" :disabled="busy"
              :class="state === tab.value ? 'bg-white font-semibold shadow-sm dark:bg-neutral-700' : 'text-neutral-500 dark:text-neutral-400'"
              @click="state = tab.value; load(0)">{{ tab.label }}</button>
          </div>
          <form class="flex w-full gap-2 sm:w-auto" role="search" @submit.prevent="search">
            <input v-model.trim="query" type="search" class="control min-w-0 flex-1" aria-label="按目标 ID 查找" placeholder="页面、用户或修订 ID" inputmode="numeric" @search="search">
            <button class="secondary" :disabled="busy">查找</button>
          </form>
        </div>
        <p v-if="loading" role="status" class="py-14 text-center text-sm text-neutral-500">正在加载…</p>
        <div v-else-if="!rules.length" class="space-y-2 px-4 py-14 text-center">
          <LucideIcon name="ShieldCheck" class="mx-auto h-8 w-8 text-neutral-400" />
          <p class="font-medium">{{ filter ? '没有匹配的规则' : state === 'active' ? '暂无生效中的规则' : '暂无规则记录' }}</p>
          <button v-if="filter" class="text-sm underline" @click="query = ''; search()">清除筛选</button>
        </div>
        <ul v-else class="divide-y divide-neutral-200 dark:divide-neutral-800">
          <li v-for="rule in rules" :key="rule.id" class="space-y-3 p-4 sm:p-5">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex flex-wrap items-center gap-2 text-sm">
                  <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="rule.revokedAt ? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400' : 'bg-[var(--g-accent-soft)] text-[rgb(var(--accent-strong))]'">{{ rule.revokedAt ? '已解除' : '生效中' }}</span>
                  <strong class="break-all">{{ labelFor(rule) }}</strong>
                </div>
                <p class="whitespace-pre-wrap break-words text-sm">{{ rule.reason }}</p>
                <p class="break-all text-xs leading-5 text-neutral-500 dark:text-neutral-400">规则 #{{ rule.id }} · {{ formatDate(rule.createdAt) }} 由 {{ rule.createdBy }} 创建</p>
                <p v-if="rule.revokedAt" class="break-all text-xs leading-5 text-neutral-500 dark:text-neutral-400">{{ formatDate(rule.revokedAt) }} 由 {{ rule.revokedBy }} 解除</p>
              </div>
              <button v-if="!rule.revokedAt && revoking !== rule.id" class="secondary" :disabled="busy" @click="revoking = rule.id">解除</button>
            </div>
            <div v-if="revoking === rule.id" class="flex flex-wrap items-center justify-end gap-2 rounded-lg bg-neutral-100 p-3 text-sm dark:bg-neutral-800">
              <p class="mr-auto">解除后，未被其他规则隐藏的内容将重新公开。</p>
              <button class="secondary" :disabled="busy" @click="revoking = null">取消</button>
              <button class="primary" :disabled="busy" @click="revoke(rule.id)">确认解除</button>
            </div>
          </li>
        </ul>
        <footer class="flex items-center justify-between gap-2 border-t border-neutral-200 px-4 py-3 text-sm dark:border-neutral-800">
          <span>共 {{ total }} 条 · 第 {{ offset / 20 + 1 }} 页</span>
          <div class="flex gap-2">
            <button class="secondary" :disabled="!offset || loading || busy" @click="load(offset - 20)">上一页</button>
            <button class="secondary" :disabled="offset + 20 >= total || loading || busy" @click="load(offset + 20)">下一页</button>
          </div>
        </footer>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { useAuth } from '~/composables/useAuth'

useHead({ title: '内容隐藏规则 · 管理中心', meta: [{ name: 'robots', content: 'noindex' }] })
const { $bff } = useNuxtApp()
const { user, status, fetchCurrentUser } = useAuth()
const endpoint = '/admin/moderation'
const choices = [
  { type: 'PAGE', label: '整个页面', hint: '隐藏搜索结果、详情、源码和所有历史版本。' },
  { type: 'USER_REVISION', label: '用户的全部修订', hint: '隐藏该用户过去和今后的编辑，保留作品、投票和用户资料。' },
  { type: 'REVISION', label: '单条修订', hint: '只隐藏指定页面的一条修订，保留其他编辑。' }
] as const
const tabs = [{ value: 'active', label: '生效中' }, { value: 'revoked', label: '已解除' }, { value: 'all', label: '全部' }]
type Scope = typeof choices[number]['type']
type Rule = {
  id: number
  type: Scope
  pageWikidotId: number | null
  userWikidotId: number | null
  revisionWikidotId: number | null
  reason: string
  createdAt: string
  createdBy: string
  revokedAt: string | null
  revokedBy: string | null
}
type Preview = { label: string | null; pages: number; revisions: number }
const authorized = ref(false)
const rules = ref<Rule[]>([])
const state = ref('active')
const query = ref('')
const filter = ref('')
const total = ref(0)
const offset = ref(0)
const loading = ref(false)
const busy = ref(false)
const notice = ref('')
const error = ref('')
const editing = ref(false)
const type = ref<Scope>('PAGE')
const input = ref('')
const revision = ref('')
const reason = ref('')
const preview = ref<Preview | null>(null)
const targetField = ref<HTMLInputElement>()
const revoking = ref<number | null>(null)
let request = 0
const targetId = computed(() => {
  const path = type.value === 'USER_REVISION' ? 'user' : 'page'
  const url = input.value.match(/^(?:https?:\/\/scpper\.mer\.run)?\/(page|user)\/(\d+)\/?(?:[?#].*)?$/i)
  return parseId(url?.[1] === path ? url[2] : input.value)
})

function parseId(value: string) {
  return /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 2147483647 ? Number(value) : null
}
function labelFor(rule: Rule) {
  if (rule.type === 'USER_REVISION') return `用户 #${rule.userWikidotId} 的全部修订`
  return `页面 #${rule.pageWikidotId}` + (rule.revisionWikidotId ? ` · 修订 #${rule.revisionWikidotId}` : '')
}
function formatDate(value: string) {
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}
function fail(err: any) {
  const messages: Record<string, string> = {
    target_not_found: '未找到目标，请核对 Wikidot ID 和页面归属。',
    already_hidden: '该规则已生效，请勿重复添加。',
    rule_not_active: '规则已解除，请刷新列表。',
    account_mismatch: '登录账号已切换，请刷新页面。',
    invalid_reason: '请填写 1 至 500 字的管理原因。'
  }
  const code = err?.response?.status ?? err?.statusCode
  if (code === 401 || code === 403 || err?.data?.code === 'account_mismatch') {
    authorized.value = false
    rules.value = []
    closeForm()
  }
  error.value = messages[err?.data?.error] || (code === 403 ? '当前账号没有管理权限。' : code === 401 ? '请先登录。' : '请求失败，请稍后重试。')
}
async function load(start: number) {
  const seq = ++request
  const account = user.value?.id
  loading.value = true
  error.value = ''
  revoking.value = null
  try {
    const data = await $bff<{ items: Rule[]; total: number }>(endpoint, {
      params: { offset: start, state: state.value, targetId: filter.value || undefined }
    })
    if (seq !== request || user.value?.id !== account) return
    authorized.value = true
    rules.value = data.items
    total.value = data.total
    offset.value = start
  } catch (err) {
    if (seq === request) {
      rules.value = []
      total.value = 0
      fail(err)
    }
  } finally {
    if (seq === request) loading.value = false
  }
}
async function initialize() {
  error.value = ''
  try {
    await fetchCurrentUser()
    if (status.value !== 'authenticated') { error.value = '请先登录。'; return }
    await load(0)
  } catch (err) { fail(err) }
}
function search() {
  if (query.value && !parseId(query.value)) { error.value = '请输入有效的数字 ID。'; return }
  filter.value = query.value
  void load(0)
}
function openForm() {
  notice.value = error.value = ''
  editing.value = true
  nextTick(() => targetField.value?.focus())
}
function closeForm() {
  editing.value = false
  preview.value = null
  input.value = revision.value = reason.value = ''
}
async function submit() {
  if (busy.value) return
  const id = targetId.value
  const rev = parseId(revision.value)
  if (!id || (type.value === 'REVISION' && !rev)) { error.value = '请检查链接和 Wikidot ID。'; return }
  const body = type.value === 'USER_REVISION' ? { type: type.value, userWikidotId: id }
    : { type: type.value, pageWikidotId: id, revisionWikidotId: type.value === 'REVISION' ? rev : undefined }
  busy.value = true
  error.value = notice.value = ''
  const account = user.value?.id
  try {
    if (!preview.value) {
      const data = await $bff<Preview>(endpoint + '/preview', { method: 'POST', body })
      if (account === user.value?.id) preview.value = data
      return
    }
    await $bff(endpoint, { method: 'POST', body: { ...body, reason: reason.value.trim() } })
    if (account !== user.value?.id) return
    closeForm()
    notice.value = '隐藏规则已生效。'
    query.value = filter.value = ''
    state.value = 'active'
    await load(0)
  } catch (err) { fail(err) } finally { busy.value = false }
}
async function revoke(id: number) {
  busy.value = true
  notice.value = error.value = ''
  const account = user.value?.id
  try {
    await $bff(`${endpoint}/${id}/revoke`, { method: 'POST', body: {} })
    if (account !== user.value?.id) return
    notice.value = `规则 #${id} 已解除。`
    await load(offset.value && rules.value.length === 1 && state.value === 'active' ? offset.value - 20 : offset.value)
  } catch (err) { fail(err) } finally { busy.value = false }
}
watch([type, input, revision], () => { preview.value = null })
watch(type, () => { input.value = revision.value = '' })
watch(() => user.value?.id, (id, previous) => {
  if (!previous || id === previous) return
  request++
  authorized.value = false
  rules.value = []
  closeForm()
  notice.value = ''
  error.value = '登录账号已切换，请重新验证权限。'
})
onMounted(initialize)
</script>

<style scoped>
.panel { @apply rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900; }
.field { @apply flex flex-col gap-2 text-sm font-medium; }
.control { @apply w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal outline-none dark:border-neutral-700 dark:bg-neutral-800; }
.control:focus { border-color: var(--g-accent); box-shadow: 0 0 0 2px var(--g-accent-soft); }
.primary, .secondary { @apply inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50; }
.primary { @apply bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300; }
.secondary { @apply border border-neutral-200 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800; }
</style>

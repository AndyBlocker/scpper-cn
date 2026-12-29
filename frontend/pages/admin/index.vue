<template>
  <section class="ad-stack">
    <header class="ad-head ad-row">
      <div><h1>账号管理</h1><p class="ad-sub">查看站内账号、登录状态与 Wikidot 绑定关系</p></div>
      <button class="ad-btn" :disabled="loading" @click="refresh(offset)"><RefreshCw :size="15" />刷新</button>
    </header>
    <div class="ad-surface ad-stats">
      <button v-for="stat in stats" :key="stat.key" :aria-pressed="stat.key === selected" @click="choose(stat.key)">
        <span class="ad-sub">{{ stat.label }}</span><strong>{{ stat.value?.toLocaleString() ?? '—' }}</strong>
      </button>
    </div>
    <p v-if="notice" class="ad-msg ok" role="status">{{ notice }}</p>
    <p v-if="error && !target" class="ad-msg bad" role="alert">{{ error }}</p>
    <div class="ad-surface">
      <form class="ad-tools" @submit.prevent="search">
        <input v-model.trim="query" type="search" aria-label="搜索账号" class="ad-input ad-grow" placeholder="邮箱、昵称、账号 ID 或 Wikidot ID" maxlength="200">
        <select v-model="status" class="ad-input" aria-label="账号状态" @change="search">
          <option value="">全部状态</option><option v-for="(label, key) in labels" :key="key" :value="key">{{ label }}</option>
        </select>
        <select v-model="binding" class="ad-input" aria-label="绑定状态" @change="search">
          <option value="">绑定状态</option><option value="bound">已绑定</option><option value="unbound">未绑定</option>
        </select>
        <button class="ad-btn primary"><Search :size="15" />搜索</button>
        <button v-if="query || applied || binding || status" type="button" class="ad-btn" @click="choose('all')">重置</button>
      </form>
      <div v-if="loading" class="ad-empty" role="status">正在加载账号…</div>
      <div v-else-if="!accounts.length" class="ad-empty">{{ error ? '账号列表加载失败' : '没有符合条件的账号' }}</div>
      <table v-else class="ad-table" aria-label="注册账号">
        <thead><tr><th>账号 / 邮箱</th><th>状态</th><th>Wikidot</th><th>最近登录 · 东八区</th><th>操作</th></tr></thead>
        <tbody><tr v-for="account in accounts" :key="account.id">
          <td><strong>{{ account.displayName || '未设置昵称' }}</strong><small>{{ account.email }}</small></td>
          <td><span class="ad-pill" :class="{ ok: account.status === 'ACTIVE', bad: account.status === 'DISABLED' }">{{ labels[account.status] }}</span></td>
          <td data-label="Wikidot">
            <NuxtLink v-if="account.linkedWikidotId" class="ad-link" :to="'/user/' + account.linkedWikidotId">#{{ account.linkedWikidotId }}</NuxtLink>
            <span v-else class="ad-sub">未绑定</span>
          </td>
          <td data-label="最近登录" class="last">{{ account.lastLoginAt ? adminDate(account.lastLoginAt, true) : '尚未登录' }}</td>
          <td><div class="ad-actions">
            <button class="ad-btn" @click="open(account, 'detail')">详情</button>
            <button class="ad-btn" @click="open(account, 'link')">{{ account.linkedWikidotId ? '换绑' : '绑定' }}</button>
          </div></td>
        </tr></tbody>
      </table>
      <AdminPager :offset="offset" :total="total" :disabled="loading" @page="refresh" />
    </div>
    <AdminDialog v-if="target" :title="mode === 'detail' ? '账号详情' : mode === 'unlink' ? '确认解除绑定' : '绑定 Wikidot 账号'" :busy="busy" :error="error" @close="close">
      <div class="ad-msg"><strong>{{ target.displayName || '未设置昵称' }}</strong> · {{ target.email }}<p>当前绑定 {{ target.linkedWikidotId ? '#' + target.linkedWikidotId : '未绑定' }}</p></div>
      <template v-if="mode === 'detail'">
        <p>账号 ID {{ target.id }}</p><p>注册时间 {{ adminDate(target.createdAt, true) }} · 东八区</p>
        <p>账号状态 {{ labels[target.status] }}</p>
        <NuxtLink v-if="target.linkedWikidotId" :to="{path:'/admin/moderation', query:{ author: target.linkedWikidotId }}" class="ad-link">查看该用户发起的讨论串 →</NuxtLink>
      </template>
      <p v-else-if="mode === 'unlink'">解除后，该账号将失去此 Wikidot 身份。请核对上方邮箱与编号。</p>
      <template v-else>
        <form class="ad-actions" @submit.prevent="lookup">
          <input v-model.trim="input" class="ad-input ad-grow" aria-label="Wikidot ID 或用户名" placeholder="Wikidot ID 或用户名" required :disabled="busy" @input="clearCandidate">
          <button class="ad-btn" :disabled="busy || !input">查找</button>
        </form>
        <div v-if="matches.length && !candidate" class="ad-stack tight">
          <button v-for="item in matches" :key="item.wikidotId" class="ad-msg ad-row" :disabled="busy" @click="pick(item)">{{ item.displayName }} <span>#{{ item.wikidotId }}</span></button>
        </div>
        <template v-if="candidate">
          <p class="ad-msg ok">目标身份 {{ candidate.displayName }} · #{{ candidate.wikidotId }}</p>
          <label v-if="target.linkedWikidotId" class="ad-check"><input v-model="replace" type="checkbox">确认替换当前绑定 #{{ target.linkedWikidotId }}</label>
          <label v-if="owner" class="ad-check"><input v-model="transfer" type="checkbox">确认从 {{ owner.email }} 转移该身份，原账号将失去此绑定</label>
        </template>
      </template>
      <template #footer>
        <button class="ad-btn" :disabled="busy" @click="close">取消</button>
        <template v-if="mode === 'detail'">
          <button v-if="target.linkedWikidotId" class="ad-btn danger" @click="mode = 'unlink'">解除绑定</button>
          <button class="ad-btn primary" @click="mode = 'link'">{{ target.linkedWikidotId ? '更换绑定' : '绑定账号' }}</button>
        </template>
        <button v-else-if="mode === 'unlink'" class="ad-btn danger" :disabled="busy" @click="change">确认解绑</button>
        <button v-else class="ad-btn primary" :disabled="busy || !candidate || (!!target.linkedWikidotId && !replace) || (!!owner && !transfer)" @click="change">确认绑定</button>
      </template>
    </AdminDialog>
  </section>
</template>

<script setup lang="ts">
import { RefreshCw, Search } from 'lucide-vue-next'
import { adminDate, adminId } from '~/utils/admin'
useHead({ title: '账号管理 · 管理中心' })
const labels = { ACTIVE: '正常', DISABLED: '已停用', PENDING_VERIFICATION: '待验证' }
type Account = { id: string; displayName: string | null; email: string; status: keyof typeof labels; createdAt: string; lastLoginAt: string | null; linkedWikidotId: number | null }
type Overview = { totalUsers: number; boundUsers: number; pendingUsers: number }
type Result = { items: Account[]; total: number; overview: Overview }
type Identity = { wikidotId: number; displayName: string }
type Mode = 'link' | 'unlink' | 'detail'
const { api, load, save, error, notice, busy, loading } = useAdmin()
const query = ref('')
const applied = ref('')
const status = ref('')
const binding = ref('')
const offset = ref(0)
const total = ref(0)
const accounts = ref<Account[]>([])
const overview = ref<Overview>()
const selected = computed(() => applied.value ? '' : status.value ? (!binding.value && status.value === 'PENDING_VERIFICATION' ? 'pending' : '') : binding.value || 'all')
const stats = computed(() => [
  { key: 'all', label: '注册账号', value: overview.value?.totalUsers },
  { key: 'bound', label: '已绑定 Wikidot', value: overview.value?.boundUsers },
  { key: 'unbound', label: '未绑定', value: overview.value && overview.value.totalUsers - overview.value.boundUsers },
  { key: 'pending', label: '待验证', value: overview.value?.pendingUsers }
])
function refresh(start = 0) {
  return load(() => api<Result>('/admin/accounts', { params: {
    query: applied.value || undefined, status: status.value || undefined, binding: binding.value || undefined, offset: start, limit: 20
  } }), data => {
    accounts.value = data.items
    overview.value = data.overview
    total.value = data.total
    offset.value = start
  })
}
function search() { applied.value = query.value; notice.value = ''; void refresh() }
function choose(key: string) {
  query.value = ''
  binding.value = ['bound', 'unbound'].includes(key) ? key : ''
  status.value = key === 'pending' ? 'PENDING_VERIFICATION' : ''
  search()
}
const target = ref<Account>()
const mode = ref<Mode>('detail')
const input = ref('')
const matches = ref<Identity[]>([])
const candidate = ref<Identity>()
const owner = ref<Account>()
const replace = ref(false)
const transfer = ref(false)
function clearCandidate() {
  matches.value = []
  candidate.value = owner.value = undefined
  replace.value = transfer.value = false
  error.value = ''
}
function open(account: Account, action: Mode) {
  target.value = account
  mode.value = action
  input.value = notice.value = ''
  clearCandidate()
}
function close() { target.value = undefined; clearCandidate() }
async function checkOwner(item: Identity) {
  if (item.wikidotId === target.value?.linkedWikidotId) { error.value = '此账号已绑定该身份。'; return }
  const data = await api<Result>('/admin/accounts', { params: { linkedId: item.wikidotId, limit: 1 } })
  owner.value = data.items[0]
  candidate.value = item
}
function pick(item: Identity) { return save(() => checkOwner(item)) }
function lookup() {
  clearCandidate()
  return save(async () => {
    const id = adminId(input.value)
    if (id) {
      const identity = await api<Identity>('/users/by-wikidot-id', { params: { wikidotId: id } })
      return checkOwner(identity)
    }
    const data = await api<{ results: Identity[] }>('/search/users', { params: { query: input.value, limit: 20 } })
    matches.value = data.results.filter(x => x.wikidotId > 0)
    if (!matches.value.length) error.value = '未找到匹配的 Wikidot 用户。'
    else if (matches.value.length === 1) await checkOwner(matches.value[0])
  })
}
function change() {
  return save(async () => {
    const account = target.value
    if (!account || (mode.value === 'link' && !candidate.value)) return
    const expectedLinkedId = account.linkedWikidotId ?? null
    const body = mode.value === 'link' ? {
      expectedLinkedId, expectedOwnerId: owner.value?.id ?? null,
      wikidotId: candidate.value!.wikidotId, force: replace.value, takeover: transfer.value
    } : { expectedLinkedId }
    await api('/admin/accounts/' + encodeURIComponent(account.id) + '/' + mode.value, { method: 'POST', body })
    close()
    notice.value = '已更新 ' + account.email + ' 的绑定关系。'
    await refresh(offset.value && accounts.value.length === 1 && binding.value ? offset.value - 20 : offset.value)
  })
}
onMounted(() => refresh())
</script>

<style scoped>
@media(min-width:741px) { td:first-child { max-width: 245px; } }
@media(max-width:740px) { .last { grid-column: 1 / -1; } }
</style>

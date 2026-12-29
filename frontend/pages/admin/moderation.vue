<template>
  <section class="ad-stack">
    <header class="ad-head ad-row">
      <div><h1>内容管理</h1><p class="ad-sub">从公开内容中隐藏指定记录，保留原始数据与历史统计。</p></div>
      <div class="ad-actions">
        <button class="ad-btn" @click="open('forum')"><MessagesSquare :size="16" />复核讨论串</button>
        <button class="ad-btn primary" @click="open('rule')"><Plus :size="16" />新增规则</button>
      </div>
    </header>
    <p v-if="notice" role="status" class="ad-msg ok">{{ notice }}</p>
    <p v-if="error && !dialog" role="alert" class="ad-msg bad">{{ error }} <button class="ad-link" @click="refresh(offset)">重试</button></p>
    <div class="ad-surface">
      <form class="ad-tools" @submit.prevent="search">
        <div class="ad-tabs">
          <button v-for="(label, key) in states" :key="key" type="button" :aria-pressed="state === key" @click="state = key; search()">{{ label }}</button>
        </div>
        <select v-model="scope" aria-label="规则类型" class="ad-input" @change="search">
          <option value="">全部类型</option><option v-for="(label, key) in labels" :key="key" :value="key">{{ label }}</option>
        </select>
        <input v-model.trim="query" type="search" aria-label="目标 ID" placeholder="页面、用户、修订、讨论串或回复 ID" class="ad-input ad-grow" inputmode="numeric">
        <button class="ad-btn">查找</button>
        <button v-if="filter || query || scope" type="button" class="ad-btn" @click="reset">重置</button>
      </form>
      <p v-if="loading" class="ad-empty" role="status">正在加载规则…</p>
      <div v-else-if="!items.length" class="ad-empty">
        <ShieldCheck :size="30" /><strong>{{ filter || scope ? '没有匹配的规则' : state === 'active' ? '暂无生效中的规则' : '暂无规则记录' }}</strong>
        <button v-if="filter || scope" class="ad-link" @click="reset">清除筛选</button>
      </div>
      <ul v-else class="ad-list">
        <li v-for="item in items" :key="item.id" class="ad-row">
          <div class="ad-grow ad-stack tight">
            <div class="ad-actions">
              <span class="ad-pill" :class="{ ok: !item.revokedAt }">{{ item.revokedAt ? '已解除' : '生效中' }}</span>
              <strong>{{ describe(item) }}</strong><small>规则 #{{ item.id }}</small>
            </div>
            <p class="whitespace-pre-wrap">{{ item.reason }}</p>
            <small>{{ adminDate(item.createdAt, true) }} · {{ item.createdBy }} 创建
              <template v-if="item.revokedAt"> · {{ adminDate(item.revokedAt, true) }} 由 {{ item.revokedBy }} 解除</template>
            </small>
          </div>
          <button v-if="!item.revokedAt" class="ad-btn" @click="open('revoke',item)">解除</button>
        </li>
      </ul>
      <AdminPager :offset="offset" :total="total" :disabled="busy || loading" @page="refresh" />
    </div>
    <AdminDialog v-if="dialog" :title="dialog === 'rule' ? '新增隐藏规则' : dialog === 'forum' ? '复核讨论串' : '解除隐藏规则'" :busy="busy" :error="error" @close="close">
      <template v-if="dialog === 'revoke' && target">
        <strong>{{ describe(target) }}</strong><p class="ad-msg">{{ target.reason }}</p>
        <p>解除后，未被其他规则隐藏的内容将重新公开。操作记录会保留。</p>
      </template>
      <fieldset v-else class="ad-stack" :disabled="busy">
        <template v-if="dialog === 'rule'">
          <div class="ad-stack tight">
            <label v-for="choice in choices" :key="choice.type" class="ad-check ad-msg option" :class="{ chosen: type === choice.type }">
              <input v-model="type" type="radio" :value="choice.type" name="scope">
              <span><strong>{{ labels[choice.type] }}</strong><small class="block">{{ choice.hint }}</small></span>
            </label>
          </div>
          <label v-if="type === 'FORUM_POST'" class="ad-field">回复 ID 或链接
            <input v-model.trim="input" class="ad-input" placeholder="回复 ID、本站楼层链接或 Wikidot 原帖链接">
            <small>可在讨论串点击楼层号复制链接。直接输入数字时请填回复 ID，不能填楼层号。</small>
          </label>
          <label v-else class="ad-field">{{ isUserRule ? 'Wikidot 用户 ID 或用户链接' : 'Wikidot 页面 ID 或页面链接' }}
            <input v-model.trim="input" class="ad-input" :placeholder="isUserRule ? '用户 ID 或 /user/…' : '页面 ID 或 /page/…'">
          </label>
          <label v-if="type === 'REVISION'" class="ad-field">Wikidot 修订 ID<input v-model.trim="revision" class="ad-input" inputmode="numeric"></label>
          <div v-if="postPreview" class="ad-msg ad-stack tight" role="status">
            <strong>{{ postPreview.label }} · 讨论串 #{{ postPreview.threadId }}</strong>
            <span>回复 #{{ postPreview.postId }} · {{ postPreview.author || '未知作者' }} · {{ adminDate(postPreview.createdAt, true) }}</span>
            <p v-if="postPreview.title || postPreview.excerpt" class="line-clamp-5">{{ postPreview.title }} {{ postPreview.excerpt }}</p>
            <p v-if="postPreview.hidden" class="ad-msg bad">该回复已有生效规则。</p>
            <p v-else-if="postPreview.threadHidden">所属讨论串已隐藏。新增单条规则后，整串恢复时仍会屏蔽该回复。</p>
            <p>该楼层将显示隐藏提示，保留 {{ postPreview.replies }} 条直接跟帖。其他人手动引用的内容需另行处理。</p>
          </div>
          <div v-else-if="preview" class="ad-msg" role="status">
            <strong>{{ preview.label || '未命名' }} · #{{ id }}</strong>
            <template v-if="type === 'USER_PROFILE'">
              <p>涉及 {{ preview.pages }} 个署名页面、{{ preview.threads }} 个讨论串和 {{ preview.posts }} 条帖子。</p>
              <p>个人页将返回 404，搜索和排行榜不再列出此人。作品和讨论保留，署名显示为「[用户已隐藏]」。手动引用和其他规则不受影响。</p>
            </template>
            <template v-else>
              <p>匹配 {{ preview.pages }} 个页面、{{ preview.revisions }} 条修订，已按页面和修订 ID 去重，含已隐藏记录。</p>
              <p>{{ type === 'PAGE' ? '详情与历史链接将返回 404。' : '当前正文保持公开。如正文也需隐藏，请设置整页规则。' }}</p>
            </template>
          </div>
        </template>
        <template v-else>
          <div class="ad-tabs">
            <button type="button" :aria-pressed="byAuthor" @click="byAuthor = true">按发起人查找</button>
            <button type="button" :aria-pressed="!byAuthor" @click="byAuthor = false">指定讨论串</button>
          </div>
          <form class="ad-actions" @submit.prevent="lookup(0)">
            <input v-model.trim="input" class="ad-input ad-grow" :aria-label="byAuthor ? '发起人 ID' : '讨论串 ID'" :placeholder="byAuthor ? 'Wikidot 用户 ID 或用户链接' : '讨论串 ID 或 /forums/t/…'">
            <button class="ad-btn" :disabled="!input">查询</button>
          </form>
          <p class="ad-sub">仅处理勾选的讨论串和串内全部回复。发起人其他内容与今后发帖不受影响。</p>
          <template v-if="forum">
            <div class="ad-row">
              <strong>已选 {{ selected.length }} 串 · 含 {{ posts }} 条存档帖子</strong>
              <button v-if="eligible.length" class="ad-link" @click="selected = allEligible ? [] : eligible">{{ allEligible ? '取消全选' : '选中本页仅涉及发起人的串' }}</button>
            </div>
            <div class="threads ad-stack tight">
              <label v-for="row in forum.items" :key="row.id" class="ad-check ad-msg option" :class="{ chosen: selected.includes(row.id) }">
                <input v-model="selected" type="checkbox" :value="row.id" :disabled="row.hidden">
                <span><strong>{{ row.title || '无标题' }}</strong>
                  <small class="block">#{{ row.id }} · {{ row.category }} · {{ adminDate(row.createdAt, true) }} · {{ row.posts }} 帖 {{ row.linked ? '· 页面讨论' : '' }} {{ row.isDeleted ? '· 已删除' : '' }} {{ row.hidden ? '· 已隐藏' : '' }}</small>
                  <NuxtLink v-if="!row.hidden && !row.isDeleted" class="ad-link text-xs" :to="'/forums/t/' + row.id" target="_blank" rel="noopener noreferrer">另开查看讨论 ↗</NuxtLink>
                  <small v-if="row.others" class="ad-pill bad">涉及 {{ row.others }} 条其他作者或身份不明的帖子</small>
                </span>
              </label>
              <p v-if="!forum.items.length" class="ad-sub">没有匹配的讨论串</p>
            </div>
            <AdminPager v-if="forum.total > 50" :offset="forumOffset" :total="forum.total" :limit="50" @page="lookup" />
          </template>
          <p v-if="confirmed" class="ad-msg bad" role="status">将隐藏 {{ selected.length }} 个讨论串及其全部回复，每串生成一条可独立解除的规则。</p>
        </template>
        <label class="ad-field">管理原因 · 仅管理员可见
          <textarea v-model="reason" class="ad-input" rows="2" maxlength="500" placeholder="简要说明处理原因，仅管理员可见" />
        </label>
      </fieldset>
      <template #footer>
        <button class="ad-btn" :disabled="busy" @click="close">取消</button>
        <button v-if="dialog === 'revoke'" class="ad-btn primary" :disabled="busy" @click="revoke">确认解除</button>
        <button v-else class="ad-btn primary" :disabled="busy || postPreview?.hidden || !reason.trim() || (dialog === 'forum' ? !selected.length : !input)" @click="submit">{{ preview || postPreview || confirmed ? '确认隐藏' : '预览影响范围' }}</button>
      </template>
    </AdminDialog>
  </section>
</template>

<script setup lang="ts">
import { MessagesSquare, Plus, ShieldCheck } from 'lucide-vue-next'
import { adminDate, adminId, adminPostTarget } from '~/utils/admin'
useHead({ title: '内容管理 · 管理中心' })
const route = useRoute()
const { api, load, save, busy, loading, error, notice } = useAdmin()
const base = '/admin/moderation'
const states = { active: '生效中', revoked: '已解除', all: '全部' }
const labels = { PAGE: '整个页面', USER_REVISION: '用户的全部修订', USER_PROFILE: '用户资料与昵称', REVISION: '单条修订', FORUM_THREAD: '讨论串', FORUM_POST: '单条回复' }
const choices = [
  { type: 'FORUM_POST', hint: '仅屏蔽这条回复的作者、标题和正文，保留原楼层与跟帖。' },
  { type: 'PAGE', hint: '隐藏页面、历史版本、源码和关联讨论。' },
  { type: 'USER_PROFILE', hint: '隐藏个人页和公开昵称，保留作品、投票、讨论与修订。' },
  { type: 'USER_REVISION', hint: '隐藏过去和今后的编辑，保留用户资料、投票及署名。' },
  { type: 'REVISION', hint: '仅隐藏该页面指定修订的所有快照和关联修订源码。' }
] as const
type Rule = { id: number; type: keyof typeof labels; pageWikidotId?: number; revisionWikidotId?: number; userWikidotId?: number; forumThreadId?: number; forumPostId?: number; reason: string; createdAt: string; createdBy: string; revokedAt?: string; revokedBy?: string }
type Thread = { id: number; title: string; category: string; createdAt: string; linked: boolean; posts: number; others: number; isDeleted: boolean; hidden: boolean }
type Result<T> = { items: T[]; total: number }
const state = ref<keyof typeof states>('active')
const scope = ref('')
const query = ref('')
const filter = ref('')
const offset = ref(0)
const total = ref(0)
const items = ref<Rule[]>([])
const dialog = ref<'rule' | 'forum' | 'revoke'>()
const target = ref<Rule>()
const type = ref<typeof choices[number]['type']>('PAGE')
const isUserRule = computed(() => type.value === 'USER_PROFILE' || type.value === 'USER_REVISION')
const input = ref('')
const revision = ref('')
const reason = ref('')
const preview = ref<{ label: string; pages: number; revisions?: number; threads?: number; posts?: number }>()
type PostPreview = {
  postId: number; threadId: number; label: string; author?: string; createdAt?: string
  title?: string; excerpt?: string; replies: number; hidden: boolean; threadHidden: boolean
}
const postPreview = ref<PostPreview>()
const byAuthor = ref(true)
const selected = ref<number[]>([])
const confirmed = ref(false)
const forumOffset = ref(0)
const forum = ref<Result<Thread>>()
const eligible = computed(() => forum.value?.items.filter(x => !x.hidden && !x.isDeleted && !x.others).map(x => x.id) || [])
const allEligible = computed(() => eligible.value.length === selected.value.length && eligible.value.every(id => selected.value.includes(id)))
const posts = computed(() => forum.value?.items.reduce((n,x) => n + (selected.value.includes(x.id) ? x.posts : 0),0) || 0)
const id = computed(() => {
  const path = dialog.value === 'forum' ? (byAuthor.value ? 'user' : 'forums/t') : isUserRule.value ? 'user' : 'page'
  const match = input.value.match(/^(?:https?:\/\/scpper\.mer\.run)?\/(page|user|forums\/t)\/(\d+)\/?(?:[?#].*)?$/i)
  return adminId(match?.[1] === path ? match[2] : input.value)
})
function describe(r: Rule) {
  if (r.type === 'USER_PROFILE') return '用户 #' + r.userWikidotId + ' 的资料与昵称'
  if (r.type === 'USER_REVISION') return '用户 #' + r.userWikidotId + ' 的全部修订'
  if (r.type === 'FORUM_POST') return '讨论串回复 #' + r.forumPostId
  if (r.type === 'FORUM_THREAD') return '讨论串 #' + r.forumThreadId
  return '页面 #' + r.pageWikidotId + (r.revisionWikidotId ? ' · 修订 #' + r.revisionWikidotId : '')
}
function refresh(start = 0) {
  return load(() => api<Result<Rule>>(base, { params: { state: state.value, targetId: filter.value || undefined, type: scope.value || undefined, offset: start } }), data => {
    offset.value = start
    total.value = data.total
    items.value = data.items
  })
}
function search() {
  if (query.value && !adminId(query.value)) { error.value = '请输入有效的数字 ID。'; return }
  filter.value = query.value
  void refresh()
}
function reset() { query.value = scope.value = ''; search() }
function clear() {
  preview.value = forum.value = postPreview.value = undefined
  selected.value = []
  confirmed.value = false
  error.value = ''
}
function close() { dialog.value = undefined; clear() }
function open(action: NonNullable<typeof dialog.value>, rule?: Rule) {
  clear()
  target.value = rule
  dialog.value = action
  type.value = 'PAGE'
  byAuthor.value = true
  input.value = revision.value = reason.value = notice.value = ''
}
watch([input, revision], clear, { flush: 'sync' })
watch([byAuthor, type], () => { input.value = revision.value = ''; clear() }, { flush: 'sync' })
watch(selected, () => { confirmed.value = false }, { deep: true })
function lookup(start: number) {
  clear()
  if (!id.value) { error.value = '请检查 ID 或链接。'; return }
  const body = byAuthor.value ? { authorId: id.value } : { threadId: id.value }
  return save(async () => {
    forumOffset.value = start
    forum.value = await api<Result<Thread>>(base + '/forum/preview', { method: 'POST', body: { ...body, offset: start } })
  })
}
async function previewPost() {
  const target = adminPostTarget(input.value)
  if (!target) { error.value = '请填写有效的回复 ID 或带楼层号的讨论链接。'; return }
  let postId = target.postId
  if (target.floor && target.threadId) {
    // Resolve the floor once. Confirm using only the reviewed stable post ID.
    const page = await api<{ posts: { id: number; floor: number }[] }>('/forums/threads/' + target.threadId, {
      params: { order: 'asc', limit: 1, page: target.floor }
    })
    if (page.posts[0]?.floor === target.floor) postId = page.posts[0].id
  }
  if (!postId) { error.value = '讨论串中没有这个楼层。'; return }
  const result = await api<PostPreview>(base + '/preview', { method: 'POST', body: { type: 'FORUM_POST', forumPostId: postId } })
  if (target.threadId && result.threadId !== target.threadId) { error.value = '该回复不属于指定讨论串。'; return }
  postPreview.value = result
}
function submit() {
  if (type.value !== 'FORUM_POST' && !id.value) { error.value = '请检查 ID 或链接。'; return }
  const why = reason.value.trim()
  return save(async () => {
    try {
      if (dialog.value === 'forum') {
        if (!confirmed.value) { confirmed.value = true; return }
        await api(base + '/forum/apply', { method: 'POST', body: { authorId: byAuthor.value ? id.value : undefined, threadIds: selected.value, reason: why } })
      } else if (type.value === 'FORUM_POST') {
        if (!postPreview.value) return await previewPost()
        if (postPreview.value.hidden) return
        await api(base, { method: 'POST', body: { type: type.value, forumPostId: postPreview.value.postId, reason: why } })
      } else {
        const rev = adminId(revision.value)
        if (type.value === 'REVISION' && !rev) { error.value = '请输入修订 ID。'; return }
        const body = isUserRule.value ? { type: type.value, userWikidotId: id.value } :
          { type: type.value, pageWikidotId: id.value, revisionWikidotId: type.value === 'REVISION' ? rev : undefined }
        if (!preview.value) {
          preview.value = await api<NonNullable<typeof preview.value>>(base + '/preview', { method: 'POST', body })
          return
        }
        await api(base, { method: 'POST', body: { ...body, reason: why } })
      }
    } catch (err) {
      const code = (err as { data?: { error?: string } }).data?.error
      if (code === 'target_not_found') { error.value = '未找到目标，请核对 ID 和页面归属。'; return }
      if (code === 'already_hidden') { error.value = '该规则已生效，请勿重复添加。'; return }
      if (code === 'selection_changed') { clear(); error.value = '讨论串状态已变化，请重新查询后勾选。'; return }
      throw err
    }
    close()
    notice.value = '隐藏规则已生效。'
    state.value = 'active'
    reset()
  })
}
function revoke() {
  return save(async () => {
    await api(base + '/' + target.value!.id + '/revoke', { method: 'POST', body: {} })
    close()
    notice.value = '规则已解除。'
    await refresh(offset.value && items.value.length === 1 && state.value === 'active' ? offset.value - 20 : offset.value)
  })
}
onMounted(() => {
  void refresh()
  if (typeof route.query.author === 'string' && adminId(route.query.author)) {
    open('forum')
    input.value = route.query.author
    void lookup(0)
  }
})
</script>

<style scoped>
.option { border: 1px solid transparent; }
.option.chosen { border-color: var(--ad-accent); background: var(--g-accent-soft); }
.threads { max-height: 32vh; overflow: auto; }
</style>

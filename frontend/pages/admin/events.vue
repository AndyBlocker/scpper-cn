<template>
  <section class="ad-stack">
    <header class="ad-row ad-head">
      <div><h1>活动月历</h1><p class="ad-sub">管理公开日历与未发布的草稿 · 东八区</p></div>
      <button class="ad-btn primary" @click="open()"><Plus :size="16" />新增活动</button>
    </header>
    <p v-if="notice" role="status" class="ad-msg ok">{{ notice }}</p>
    <p v-if="error && !dialog" role="alert" class="ad-msg bad">{{ error }} <button class="ad-link" @click="refresh">重试</button></p>
    <div class="ad-surface">
      <div class="ad-tools">
        <div class="ad-tabs">
          <button v-for="tab in tabs" :key="tab" :aria-pressed="tab === state" @click="state = tab">{{ tab }} {{ count(tab) }}</button>
        </div>
        <input v-model.trim="query" type="search" placeholder="搜索活动标题或摘要" aria-label="搜索活动" class="ad-input ad-grow">
      </div>
      <p v-if="loading" role="status" class="ad-empty">正在加载活动…</p>
      <p v-else-if="!filtered.length" class="ad-empty">没有符合条件的活动</p>
      <ul v-else class="ad-list">
        <li v-for="ev in filtered.slice(offset,offset+20)" :key="ev.id" class="ad-row">
          <div class="event-date"><strong>{{ adminDate(ev.startsAt).slice(5) }}</strong><small>{{ adminDate(ev.startsAt).slice(0,4) }}</small></div>
          <div class="ad-grow">
            <div class="ad-actions"><span class="ad-dot" :style="{ backgroundColor: ev.color || 'var(--ad-accent)' }"></span><strong>{{ ev.title }}</strong>
              <span class="ad-pill" :class="{ ok: ev.isPublished }">{{ ev.isPublished ? '已发布' : '草稿' }}</span>
            </div>
            <p class="ad-sub mt-1">{{ adminDate(ev.startsAt) }} 至 {{ adminDate(ev.endsAt) }}</p>
            <p v-if="ev.summary" class="ad-sub line-clamp-2">{{ ev.summary }}</p>
          </div>
          <div class="ad-actions">
            <button class="ad-btn" :disabled="busy" @click="open(ev)">编辑</button>
            <button class="ad-btn" :disabled="busy" @click="open(ev, 'publish')">{{ ev.isPublished ? '撤下' : '发布' }}</button>
            <button class="ad-icon" :disabled="busy" :aria-label="'删除 ' + ev.title" @click="open(ev, 'delete')"><Trash2 :size="16" /></button>
          </div>
        </li>
      </ul>
      <AdminPager :total="filtered.length" :offset="offset" :disabled="busy || loading" @page="offset = $event" />
    </div>
    <AdminDialog v-if="dialog" :title="dialogTitle" :busy="busy" :error="error" @close="close">
      <form v-if="dialog === 'edit'" id="event-edit" class="ad-stack" @submit.prevent="submit">
        <label class="ad-field">活动标题<input v-model.trim="form.title" class="ad-input" required maxlength="180" autofocus></label>
        <div class="ad-grid">
          <label class="ad-field">开始日期<input v-model="form.start" class="ad-input" type="date" required></label>
          <label class="ad-field">结束日期<input v-model="form.end" class="ad-input" type="date" required :min="form.start"></label>
        </div>
        <label class="ad-field">摘要<input v-model="form.summary" class="ad-input" placeholder="在月历中简要介绍活动"></label>
        <div class="ad-row">
          <label class="ad-check">日历颜色<input v-model="form.color" type="color" class="h-8 w-12 cursor-pointer"></label>
          <label class="ad-check"><input v-model="form.published" type="checkbox">保存后公开</label>
        </div>
        <div class="ad-row"><label for="details">活动详情 · Markdown</label>
          <button type="button" class="ad-link" @click="preview = !preview">{{ preview ? '返回编辑' : '预览详情' }}</button>
        </div>
        <div v-if="preview" class="ad-msg prose dark:prose-invert max-h-72 overflow-auto" v-html="safePreview" />
        <textarea v-else id="details" v-model="form.details" class="ad-input" rows="6" placeholder="说明、规则与相关链接" />
      </form>
      <template v-else>
        <strong>{{ target?.title }}</strong>
        <p>{{ dialog === 'delete' ? '删除后无法恢复。只想从公开月历移除时，可以选择撤下。' : target?.isPublished ? '撤下后活动将保留在草稿中。' : '发布后所有访客都能在月历中看到该活动。' }}</p>
      </template>
      <template #footer>
        <button class="ad-btn" :disabled="busy" @click="close">取消</button>
        <button v-if="dialog === 'edit'" form="event-edit" type="submit" class="ad-btn primary" :disabled="busy">{{ form.published ? '保存并公开' : '保存草稿' }}</button>
        <button v-else class="ad-btn" :class="dialog === 'delete' ? 'danger' : 'primary'" :disabled="busy" @click="submit">{{ dialogTitle }}</button>
      </template>
    </AdminDialog>
  </section>
</template>

<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import MarkdownIt from 'markdown-it'
import DOMPurify from 'isomorphic-dompurify'
import { adminDate } from '~/utils/admin'
useHead({ title: '活动月历 · 管理中心' })
type EventItem = { id: string; updatedAt: string; title: string; summary: string | null; color: string | null; startsAt: string; endsAt: string; detailsMd: string | null; isPublished: boolean }
const { api, load, save, loading, busy, error, notice } = useAdmin()
const tabs = ['全部','已发布','草稿']
const query = ref('')
const offset = ref(0)
const state = ref('全部')
const items = ref<EventItem[]>([])
const dialog = ref<'edit' | 'delete' | 'publish'>()
const target = ref<EventItem>()
const dialogTitle = computed(() => dialog.value === 'edit' ? (target.value ? '编辑活动' : '新增活动') : dialog.value === 'delete' ? '确认删除' : target.value?.isPublished ? '确认撤下' : '确认发布')
const form = reactive({ title: '', start: '', end: '', summary: '', details: '', published: false, color: '' })
const preview = ref(false)
const markdown = new MarkdownIt({ html: false, breaks: true })
const safePreview = computed(() => DOMPurify.sanitize(markdown.render(form.details || '暂无详情'), { FORBID_TAGS: ['img'] }))
const results = computed(() => items.value.filter(e => [e.title, e.summary].join(' ').toLowerCase().includes(query.value.toLowerCase())))
function matches(e: EventItem, tab: string) { return tab === '全部' || (tab === '已发布') === e.isPublished }
const filtered = computed(() => results.value.filter(e => matches(e, state.value)))
function count(tab: string) { return results.value.filter(e => matches(e, tab)).length }
watch([query, state], () => { offset.value = 0 })
function refresh() {
  return load(() => api<{ items: EventItem[] }>('/admin/events'), data => {
    items.value = data.items
    if (offset.value >= filtered.value.length) offset.value = Math.max(0, offset.value - 20)
  })
}
function open(ev?: EventItem, action: 'edit' | 'publish' | 'delete' = 'edit') {
  error.value = notice.value = ''
  preview.value = false
  target.value = ev
  Object.assign(form, { title: ev?.title ?? '', start: ev ? adminDate(ev.startsAt) : '', end: ev ? adminDate(ev.endsAt) : '',
    summary: ev?.summary ?? '', color: ev?.color || '#2563eb', details: ev?.detailsMd ?? '', published: ev?.isPublished ?? false })
  dialog.value = action
}
function close() { dialog.value = undefined; error.value = '' }
function submit() {
  return save(async () => {
    const ev = target.value
    const url = '/admin/events' + (ev ? '/' + encodeURIComponent(ev.id) : '')
    if (dialog.value === 'delete') {
      await api(url, { method: 'DELETE', params: { expectedUpdatedAt: ev?.updatedAt } })
      notice.value = '活动已删除。'
    } else if (dialog.value === 'publish' && ev) {
      await api(url, { method: 'PATCH', body: { expectedUpdatedAt: ev.updatedAt, isPublished: !ev.isPublished } })
      notice.value = ev.isPublished ? '活动已撤下。' : '活动已发布。'
    } else {
      if (!form.title || !form.start || !form.end || form.end < form.start) { error.value = '请核对标题与日期范围。'; return }
      const asDate = (day: string, previous?: string) => previous && adminDate(previous) === day ? previous : day + 'T04:00:00.000Z'
      await api(url, { method: ev ? 'PATCH' : 'POST', body: {
        expectedUpdatedAt: ev?.updatedAt, title: form.title, startsAt: asDate(form.start, ev?.startsAt), endsAt: asDate(form.end, ev?.endsAt),
        detailsMd: form.details || null, summary: form.summary || null, color: form.color, isPublished: form.published
      } })
      notice.value = form.published ? '活动已保存并公开。' : '已保存为草稿。'
      state.value = '全部'
      query.value = ''
      offset.value = 0
    }
    close()
    await refresh()
  })
}
onMounted(refresh)
</script>

<style scoped>
.event-date { border-right: 1px solid var(--ad-line); padding-right: 18px; margin-right: 6px; text-align: center; }
.event-date strong { display:block; font-size: 17px; }
</style>

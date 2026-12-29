<template>
  <section class="ad-stack">
    <div class="ad-row">
      <h2>标签概率加成</h2>
      <button class="ad-btn primary" @click="edit()">新增加成</button>
    </div>
    <p v-if="notice" class="ad-msg ok" role="status">{{ notice }}</p>
    <p v-if="error && !dialog" class="ad-msg bad" role="alert">{{ error }} <button class="ad-link" @click="refresh">重试</button></p>
    <div class="ad-surface">
      <p v-if="loading || !items.length" class="ad-empty">{{ loading ? '正在加载概率加成…' : '还没有概率加成' }}</p>
      <ul v-else class="ad-list">
        <li v-for="item in items" :key="item.id" class="ad-row">
          <div class="ad-stack tight ad-grow">
            <div class="ad-actions"><strong>× {{ item.weightMultiplier }}</strong><span class="ad-pill" :class="{ ok: status(item) === '生效中' }">{{ status(item) }}</span></div>
            <p>{{ item.includeTags.length ? (item.match === 'all' ? '包含全部' : '包含任一') + ' ' + item.includeTags.join('、') : '全部卡片' }}
              <template v-if="item.excludeTags.length"> · 排除 {{ item.excludeTags.join('、') }}</template>
            </p>
            <small>{{ adminDate(item.startsAt, true) }} 至 {{ item.endsAt ? adminDate(item.endsAt, true) : '长期' }} · 东八区</small>
          </div>
          <div class="ad-actions">
            <button class="ad-btn" :disabled="busy" @click="edit(item)">编辑</button>
            <button class="ad-btn" :disabled="busy" @click="toggle(item)">{{ item.isActive ? '停用' : '启用' }}</button>
            <button class="ad-btn danger" :disabled="busy" @click="edit(item, true)">删除</button>
          </div>
        </li>
      </ul>
    </div>
    <AdminDialog v-if="dialog" :title="dialog === 'delete' ? '删除加成' : target ? '编辑加成' : '新增加成'" :error="error" :busy="busy" @close="close">
      <p v-if="dialog === 'delete'">确认永久删除 {{ target?.includeTags.join('、') || '全部卡片' }} 的 × {{ target?.weightMultiplier }} 加成？</p>
      <form v-else id="boost-form" class="ad-stack" @submit.prevent="submit">
        <label class="ad-field">包含标签<input v-model="form.include" class="ad-input" placeholder="逗号分隔，留空不限"></label>
        <label class="ad-field">排除标签<input v-model="form.exclude" class="ad-input" placeholder="命中任一标签即排除"></label>
        <div class="ad-grid">
          <label class="ad-field">匹配方式<select v-model="form.match" class="ad-input"><option value="any">包含任一</option><option value="all">包含全部</option></select></label>
          <label class="ad-field">权重倍率<input v-model.number="form.multiplier" type="number" min="0.01" step="0.01" max="10" required class="ad-input"></label>
          <label class="ad-field">开始时间 · 东八区<input v-model="form.start" type="datetime-local" :required="!!target" class="ad-input"></label>
          <label class="ad-field">结束时间 · 东八区<input v-model="form.end" type="datetime-local" class="ad-input"></label>
        </div>
        <p class="ad-sub">新增加成默认启用。未指定时间时立即开始，持续到手动停用。</p>
      </form>
      <template #footer>
        <button class="ad-btn" :disabled="busy" @click="close">取消</button>
        <button v-if="dialog === 'delete'" class="ad-btn danger" :disabled="busy" @click="submit">确认删除</button>
        <button v-else form="boost-form" class="ad-btn primary" :disabled="busy">保存加成</button>
      </template>
    </AdminDialog>
  </section>
</template>
<script setup lang="ts">
import { adminDate, adminTags, localTime, utcTime } from '~/utils/admin'
import type { GlobalBoost } from '~/types/gacha'
const { api, load, save, loading, busy, notice, error } = useAdmin()
const base = '/gacha/admin/boosts'
const items = ref<GlobalBoost[]>([])
const dialog = ref<'edit' | 'delete'>()
const target = ref<GlobalBoost>()
const form = reactive({ include: '', exclude: '', start: '', end: '', multiplier: 1.5, match: 'any' })
function status(item: GlobalBoost) {
  if (!item.isActive) return '已停用'
  if (item.endsAt && Date.parse(item.endsAt) <= Date.now()) return '已结束'
  return item.startsAt && Date.parse(item.startsAt) > Date.now() ? '未开始' : '生效中'
}
function refresh() { return load(() => api<{items: GlobalBoost[]}>(base), data => { items.value = data.items }) }
function edit(item?: GlobalBoost, remove = false) {
  target.value = item
  error.value = notice.value = ''
  Object.assign(form, { include: item?.includeTags.join(', ') || '', exclude: item?.excludeTags.join(', ') || '',
    start: localTime(item?.startsAt), end: localTime(item?.endsAt), match: item?.match || 'any', multiplier: item?.weightMultiplier || 1.5 })
  dialog.value = remove ? 'delete' : 'edit'
}
function close() { dialog.value = undefined; error.value = '' }
function toggle(item: GlobalBoost) {
  return save(async () => {
    await api(base + '/' + encodeURIComponent(item.id), { method: 'PATCH', body: { isActive: !item.isActive } })
    notice.value = item.isActive ? '加成已停用。' : '加成已启用。'
    await refresh()
  })
}
function submit() {
  return save(async () => {
    const item = target.value
    const url = item ? base + '/' + encodeURIComponent(item.id) : base
    if (dialog.value === 'delete') {
      await api(url, { method: 'DELETE' })
      notice.value = '加成已删除。'
    } else {
      if (form.end && Date.parse(utcTime(form.end)) <= (form.start ? Date.parse(utcTime(form.start)) : Date.now())) {
        error.value = '结束时间需晚于开始时间。'; return
      }
      await api(url, { method: item ? 'PATCH' : 'POST', body: {
        includeTags: adminTags(form.include), excludeTags: adminTags(form.exclude), match: form.match, weightMultiplier: form.multiplier,
        startsAt: item && form.start === localTime(item.startsAt) ? undefined : utcTime(form.start) || undefined,
        endsAt: item && form.end === localTime(item.endsAt) ? undefined : utcTime(form.end) || (item ? null : undefined)
      } })
      notice.value = '加成已保存。'
    }
    close()
    await refresh()
  })
}
onMounted(refresh)
</script>

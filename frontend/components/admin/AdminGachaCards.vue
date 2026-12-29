<template>
  <section class="ad-stack">
    <div class="ad-row">
      <h2>卡片库 <small>· {{ total }} 张</small></h2>
      <div class="ad-actions">
        <button class="ad-btn" :disabled="loading || !total" @click="batch"><SlidersHorizontal :size="15" />批量调权</button>
        <button class="ad-btn primary" @click="edit()"><Plus :size="16" />新增卡片</button>
      </div>
    </div>
    <p v-if="notice" role="status" class="ad-msg ok">{{ notice }}</p>
    <p v-if="error && !dialog" role="alert" class="ad-msg bad">{{ error }} <button class="ad-link" @click="refresh(offset)">重试</button></p>
    <div class="ad-surface">
      <form class="ad-tools" @submit.prevent="search">
        <input v-model.trim="filters.search" class="ad-input ad-grow" type="search" placeholder="按卡名或标签查询" aria-label="搜索卡片" maxlength="200">
        <select v-model="filters.rarity" class="ad-input" aria-label="稀有度" @change="search"><option value="">全部稀有度</option>
          <option v-for="(label,key) in colors" :key="key" :value="key">{{ label }}</option>
        </select>
        <button class="ad-btn" type="button" :aria-expanded="more" @click="more = !more">标签筛选{{ filters.includeTags || filters.excludeTags ? ' · 已设置' : '' }}</button>
        <button class="ad-btn primary">查询</button><button class="ad-btn" type="button" @click="reset">重置</button>
        <div v-if="more" class="ad-grid w-full">
          <label class="ad-field">包含任一标签<input v-model="filters.includeTags" class="ad-input" placeholder="用逗号分隔"></label>
          <label class="ad-field">排除任一标签<input v-model="filters.excludeTags" class="ad-input" placeholder="用逗号分隔"></label>
        </div>
      </form>
      <p v-if="loading" class="ad-empty" role="status">正在加载卡片…</p>
      <p v-else-if="!items.length" class="ad-empty">没有匹配的卡片</p>
      <table v-else class="ad-table" aria-label="常驻卡池卡片">
        <thead><tr><th>卡片 / 标签</th><th>稀有度</th><th>权重</th><th>抽取返还</th><th>操作</th></tr></thead>
        <tbody><tr v-for="item in items" :key="item.id">
          <td><strong>{{ item.title }}</strong><small>{{ item.tags.join(' · ') || '无标签' }}</small></td>
          <td><span class="ad-pill"><span class="ad-dot" :style="{ background: dots[item.rarity] }" />{{ colors[item.rarity] }}</span></td>
          <td data-label="权重">{{ item.weight > 0 ? item.weight : '已退役' }}</td>
          <td data-label="返还">{{ item.rewardTokens || '按稀有度' }}</td>
          <td><div class="ad-actions"><button class="ad-btn" @click="edit(item)">编辑</button>
            <button class="ad-icon" :aria-label="'删除 ' + item.title" @click="remove(item)"><Trash2 :size="16" /></button>
          </div></td>
        </tr></tbody>
      </table>
      <AdminPager :total="total" :offset="offset" :disabled="loading" @page="refresh" />
    </div>
    <AdminDialog v-if="dialog" :title="title" :busy="busy" :error="error" @close="close">
      <p v-if="dialog === 'remove'">确认删除「{{ target?.title }}」？此操作无法撤销。已有用户资产或历史记录的卡片会被保护。</p>
      <form v-else-if="dialog === 'card'" id="card-form" class="ad-stack" @submit.prevent="submit">
        <label class="ad-field">卡片名称<input v-model.trim="card.title" class="ad-input" maxlength="200" required></label>
        <div class="ad-grid">
          <label class="ad-field">稀有度<select v-model="card.rarity" class="ad-input"><option v-for="(label,key) in colors" :key="key" :value="key">{{ label }}</option></select></label>
          <p v-if="target && target.weight <= 0" class="ad-msg">此卡已退役，编辑时保留原权重。</p>
          <label v-else class="ad-field">权重<input v-model.number="card.weight" class="ad-input" type="number" min="1" max="1000" required></label>
          <label class="ad-field">抽取返还 · 0 跟随稀有度<input v-model.number="card.rewardTokens" class="ad-input" type="number" min="0" max="10000" required></label>
          <label class="ad-field">标签<input v-model="card.tags" class="ad-input" placeholder="用逗号分隔"></label>
          <label class="ad-field">Wikidot 页面 ID<input v-model="card.wikidotId" class="ad-input" type="number" min="1" max="2147483647"></label>
          <label class="ad-field">站内页面 ID<input v-model="card.pageId" class="ad-input" type="number" min="1" max="2147483647"></label>
        </div>
        <label class="ad-field">图片链接<input v-model.trim="card.imageUrl" class="ad-input" placeholder="https://… 或 /page-images/123" inputmode="url"></label>
      </form>
      <template v-else>
        <p class="ad-msg">作用范围 {{ summary || '常驻卡池全部卡片' }}</p>
        <fieldset :disabled="busy" class="ad-grid">
          <label class="ad-field">调整方式<select v-model="method" class="ad-input"><option value="multiplier">乘以倍率</option><option value="setWeight">设为指定值</option></select></label>
          <label class="ad-field">{{ method === 'multiplier' ? '倍率（0.01–10）' : '权重（1–1000）' }}
            <input v-model.number="amount" class="ad-input" type="number" :step="method === 'multiplier' ? 0.01 : 1">
          </label>
          <label v-if="applied.includeTags" class="ad-field">包含标签的匹配方式<select v-model="match" class="ad-input"><option value="any">任一</option><option value="all">全部</option></select></label>
        </fieldset>
        <p class="ad-sub">结果取整后限制在 1 至 1000 之间。调整会覆盖所有匹配页，跳过已退役卡片。</p>
        <p v-if="preview" role="status" class="ad-msg">匹配 {{ preview.matched }} 张，将更新 {{ preview.updated }} 张卡片。<span v-if="preview.retired">其中 {{ preview.retired }} 张已退役，保持不变。</span></p>
      </template>
      <template #footer>
        <button class="ad-btn" :disabled="busy" @click="close">取消</button>
        <button v-if="dialog === 'card'" form="card-form" class="ad-btn primary" :disabled="busy">保存卡片</button>
        <button v-else-if="dialog === 'remove'" class="ad-btn danger" :disabled="busy" @click="submit">确认删除</button>
        <button v-else class="ad-btn primary" :disabled="busy || preview?.updated === 0" @click="submit">{{ preview ? '确认调整' : '预览影响范围' }}</button>
      </template>
    </AdminDialog>
  </section>
</template>

<script setup lang="ts">
import { Plus, Trash2, SlidersHorizontal } from 'lucide-vue-next'
import type { AdminCard, Rarity } from '~/types/gacha'
import { adminRarities as colors, adminTags } from '~/utils/admin'
const { api, load, save, error, busy, notice, loading } = useAdmin()
const base = '/gacha/admin/cards'
const dots = { GOLD: '#ca8a04', PURPLE: '#9333ea', BLUE: '#2563eb', GREEN: '#059669', WHITE: '#94a3b8' }
const blank = { search: '', rarity: '', includeTags: '', excludeTags: '' }
const filters = reactive({ ...blank })
const applied = ref({ ...blank })
const more = ref(false)
const items = ref<AdminCard[]>([])
const total = ref(0)
const offset = ref(0)
const dialog = ref<'remove' | 'card' | 'batch'>()
const target = ref<AdminCard>()
const title = computed(() => dialog.value === 'remove' ? '删除卡片' : dialog.value === 'batch' ? '批量调整权重' : target.value ? '编辑卡片' : '新增卡片')
const card = reactive({ title: '', rarity: 'WHITE' as Rarity, weight: 1, rewardTokens: 0, tags: '', wikidotId: '', pageId: '', imageUrl: '' })
const preview = ref<{ matched: number; updated: number; retired: number; selection: string }>()
const method = ref('multiplier')
const match = ref('any')
const amount = ref(1.2)
const summary = computed(() => {
  const f = applied.value
  return [f.rarity && colors[f.rarity as Rarity], f.search && '搜索「' + f.search + '」', f.includeTags && '包含 ' + f.includeTags, f.excludeTags && '排除 ' + f.excludeTags].filter(Boolean).join(' · ')
})
watch([method, amount, match], () => { preview.value = undefined })
watch(method, () => { amount.value = method.value === 'multiplier' ? 1.2 : 1 })
function refresh(start = 0) {
  const f = applied.value
  items.value = []
  total.value = 0
  return load(() => api<{ items: AdminCard[]; total: number }>(base, { params: {
    ...f, rarity: f.rarity || undefined, limit: 20, offset: start
  } }), data => { items.value = data.items; total.value = data.total; offset.value = start })
}
function search() {
  applied.value = { ...filters, includeTags: adminTags(filters.includeTags).join(','), excludeTags: adminTags(filters.excludeTags).join(',') }
  Object.assign(filters, applied.value)
  notice.value = ''
  void refresh()
}
function reset() { Object.assign(filters, blank); search() }
function close() { dialog.value = undefined; error.value = '' }
function edit(item?: AdminCard) {
  target.value = item
  error.value = notice.value = ''
  Object.assign(card, { title: item?.title || '', rarity: item?.rarity || 'WHITE', weight: item?.weight || 1,
    rewardTokens: item?.rewardTokens ?? 0, tags: item?.tags.join(', ') || '', wikidotId: item?.wikidotId ?? '', pageId: item?.pageId ?? '', imageUrl: item?.imageUrl || '' })
  dialog.value = 'card'
}
function remove(item: AdminCard) { error.value = ''; target.value = item; dialog.value = 'remove' }
function batch() {
  if (Object.keys(blank).some(k => filters[k as keyof typeof blank] !== applied.value[k as keyof typeof blank])) {
    error.value = '筛选条件已修改，请先点击查询。'
    return
  }
  error.value = notice.value = ''
  preview.value = undefined
  match.value = 'any'
  dialog.value = 'batch'
}
function submit() {
  return save(async () => {
    const id = target.value?.id
    const url = id ? base + '/' + encodeURIComponent(id) : base
    let start = offset.value
    if (dialog.value === 'batch') {
      if (!(amount.value > 0) || (method.value === 'multiplier' ? amount.value > 10 : !Number.isInteger(amount.value) || amount.value > 1000)) {
        error.value = '请检查倍率或权重范围。'; return
      }
      const f = applied.value
      const before = preview.value
      preview.value = undefined
      const result = await api<{ matched: number; updated: number; retired: number; selection: string }>(base + '/batch-adjust', { method: 'POST', body: {
        rarity: f.rarity || undefined, search: f.search, includeTags: adminTags(f.includeTags), excludeTags: adminTags(f.excludeTags),
        match: match.value, [method.value]: amount.value, preview: !before, selection: before?.selection
      } })
      if (!before) { preview.value = result; return }
      notice.value = '已更新 ' + result.updated + ' 张卡片的权重。'
    } else if (dialog.value === 'remove') {
      await api(url, { method: 'DELETE' })
      if (items.value.length === 1) start = Math.max(0, start - 20)
      notice.value = '已删除卡片。'
    } else {
      if (!card.title) { error.value = '请填写卡片名称。'; return }
      const empty = id ? null : undefined
      await api(url, { method: id ? 'PATCH' : 'POST', body: {
        ...card, weight: target.value && target.value.weight <= 0 ? undefined : card.weight, tags: adminTags(card.tags), pageId: Number(card.pageId) || empty,
        wikidotId: Number(card.wikidotId) || empty, imageUrl: card.imageUrl || empty
      } })
      notice.value = '已保存「' + card.title + '」。'
    }
    close()
    await refresh(start)
  })
}
onMounted(() => refresh())
</script>
<style scoped>
@media(min-width:741px) { td:first-child { max-width: 365px; width: 46%; } }
</style>

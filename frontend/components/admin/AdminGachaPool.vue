<template>
  <section class="ad-stack">
    <p v-if="error" role="alert" class="ad-msg bad">{{ error }} <button class="ad-link" @click="refresh">重新加载</button></p>
    <p v-if="notice" class="ad-msg ok" role="status">{{ notice }}</p>
    <p v-if="loading" class="ad-empty" role="status">正在读取卡池设置…</p>
    <div v-else-if="config" class="ad-grid">
      <form class="ad-surface ad-pad ad-stack" @submit.prevent="updatePool">
        <h2>常驻卡池</h2>
        <template v-if="pool">
          <div class="ad-msg">固定消耗 单抽 {{ pool.tokenCost }} · 十连 {{ pool.tenDrawCost }} Token</div>
          <label class="ad-field">卡池名称<input v-model.trim="pool.name" class="ad-input" maxlength="120" required></label>
          <label class="ad-field">简介<textarea v-model="pool.description" class="ad-input" rows="3" maxlength="2000" /></label>
          <label class="ad-field">开始时间 · 东八区，留空不限<input v-model="start" class="ad-input" type="datetime-local"></label>
          <label class="ad-field">结束时间 · 东八区，留空不限<input v-model="end" class="ad-input" type="datetime-local"></label>
          <label class="ad-check"><input v-model="pool.isActive" type="checkbox">启用常驻卡池</label>
          <div class="ad-actions"><button class="ad-btn primary" :disabled="busy">保存卡池</button>
            <button class="ad-btn" type="button" :disabled="busy" @click="resetPool">还原</button></div>
        </template>
        <p v-else class="ad-msg">尚未初始化常驻卡池。请检查用户服务的常驻池配置及同步任务。</p>
      </form>
      <form class="ad-surface ad-pad ad-stack" @submit.prevent="updateRewards">
        <h2>稀有度返还</h2>
        <p class="ad-sub">卡片未单独设置返还时使用下方抽取值。分解结算使用固定基础值，词条加成另计。</p>
        <table class="rewards"><thead><tr><th>稀有度</th><th>抽取返还</th><th>分解基础值</th></tr></thead>
          <tbody><tr v-for="(label,key) in colors" :key="key">
            <td>{{ label }}</td><td><input v-model.number="draw[key]" :aria-label="label + '抽取返还'" type="number" class="ad-input w-full" required min="0" max="1000000"></td>
            <td>{{ config.dismantleBase[key] }}</td>
          </tr></tbody>
        </table>
        <div class="ad-actions"><button class="ad-btn primary" :disabled="busy">保存返还</button>
          <button class="ad-btn" type="button" :disabled="busy" @click="draw = { ...config.rewards.drawRewards }">还原</button></div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { GachaPool, EconomyConfig } from '~/types/gacha'
import { adminRarities as colors, localTime, utcTime } from '~/utils/admin'
type Config = { rewards: EconomyConfig; dismantleBase: EconomyConfig['dismantleRewards'] }
const { api, load, save, loading, busy, error, notice } = useAdmin()
const config = ref<Config>()
const draw = ref<EconomyConfig['drawRewards']>({ WHITE: 0, GREEN: 0, BLUE: 0, PURPLE: 0, GOLD: 0 })
const original = ref<GachaPool>()
const pool = ref<GachaPool>()
const start = ref('')
const end = ref('')
function resetPool() {
  pool.value = original.value ? { ...original.value } : undefined
  start.value = localTime(pool.value?.startsAt)
  end.value = localTime(pool.value?.endsAt)
}
function refresh() {
  return load(() => Promise.all([api<{ items: GachaPool[] }>('/gacha/admin/pools'), api<Config>('/gacha/admin/economy')]), ([pools, rewards]) => {
    original.value = pools.items[0]
    resetPool()
    config.value = rewards
    draw.value = { ...rewards.rewards.drawRewards }
  })
}
function updatePool() {
  return save(async () => {
    if (!pool.value) return
    if (start.value && end.value && end.value <= start.value) { error.value = '结束时间需晚于开始时间。'; return }
    const { name, description, isActive, id, startsAt, endsAt } = pool.value
    const result = await api<{ pool: GachaPool }>('/gacha/admin/pools/' + encodeURIComponent(id), { method: 'PATCH', body: {
      name, description: description || '', isActive,
      startsAt: start.value === localTime(startsAt) ? undefined : utcTime(start.value),
      endsAt: end.value === localTime(endsAt) ? undefined : utcTime(end.value)
    } })
    original.value = result.pool
    resetPool()
    notice.value = '常驻卡池设置已保存。'
  })
}
function updateRewards() {
  return save(async () => {
    const result = await api<{ rewards: EconomyConfig }>('/gacha/admin/economy', { method: 'PUT', body: { drawRewards: draw.value } })
    config.value!.rewards = result.rewards
    draw.value = { ...result.rewards.drawRewards }
    notice.value = '抽取返还已保存。'
  })
}
onMounted(refresh)
</script>
<style scoped>
.rewards { width: 100%; table-layout: fixed; text-align: center; font-size: 13px; }
.rewards td,.rewards th { padding: 10px 3px; border-bottom: 1px solid var(--ad-line); }
.rewards :is(td,th):first-child { text-align: left; width: 25%; }
</style>

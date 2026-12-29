<template>
  <section class="ad-stack">
    <div class="ad-row"><h2>抽取数据</h2><div class="ad-tabs">
      <button v-for="(name,key) in periods" :key="key" :aria-pressed="period === key" @click="period = key; refresh()">{{ name }}</button>
    </div></div>
    <p v-if="error" role="alert" class="ad-msg bad">{{ error }} <button class="ad-link" @click="refresh">重试</button></p>
    <p v-else-if="loading" class="ad-empty">正在加载统计…</p>
    <template v-else-if="stats">
      <div class="ad-surface ad-stats">
        <div><small>抽取订单</small><strong>{{ stats.totalDraws.toLocaleString() }}</strong></div>
        <div><small>抽取消耗</small><strong>{{ stats.totalTokensSpent.toLocaleString() }}</strong></div>
        <div><small>抽取返还</small><strong>{{ (stats.totalTokensAwarded - stats.totalTokensDismantled).toLocaleString() }}</strong></div>
        <div><small>分解所得</small><strong>{{ stats.totalTokensDismantled.toLocaleString() }}</strong></div>
      </div>
      <div class="ad-surface ad-pad ad-stack"><h2>稀有度分布</h2>
        <div v-for="r in stats.rarityDistribution" :key="r.rarity" class="dist">
          <span>{{ colors[r.rarity] }}</span><progress :value="r.percentage" max="100" :aria-label="colors[r.rarity]" /><span>{{ r.count }} 张 · {{ r.percentage }}%</span>
        </div>
      </div>
      <p class="ad-sub">以下排行取所选时间范围内最近 2,000 张抽取记录，各列最多显示 10 项。</p>
      <div class="ad-grid">
        <div class="ad-surface ad-pad ad-stack"><h2>热门卡片</h2>
          <p v-if="!stats.topPages.length" class="ad-sub">暂无抽取记录</p>
          <div v-for="row in stats.topPages" :key="row.cardId" class="ad-row"><span class="ad-grow">{{ row.title }}</span><strong>{{ row.count }}</strong></div>
        </div>
        <div class="ad-surface ad-pad ad-stack"><h2>热门标签</h2>
          <p v-if="!stats.topTags.length" class="ad-sub">暂无标签记录</p>
          <div v-for="row in stats.topTags" :key="row.tag" class="ad-row"><span>{{ row.tag }}</span><strong>{{ row.count }}</strong></div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { adminRarities as colors } from '~/utils/admin'
import type { GachaAnalytics } from '~/types/gacha'
const periods = { '7d': '近 7 天', '30d': '近 30 天', all: '全部' }
const period = ref<keyof typeof periods>('7d')
const stats = ref<GachaAnalytics>()
const { api, load, loading, error } = useAdmin()
function refresh() {
  return load(() => api<{ analytics: GachaAnalytics }>('/gacha/admin/analytics', { params: { period: period.value } }), result => { stats.value = result.analytics })
}
onMounted(refresh)
</script>

<style scoped>
.dist { display: grid; align-items: center; grid-template-columns: auto 1fr auto; gap: 16px; }
progress { width: 100%; height: 10px; accent-color: var(--ad-accent); }
</style>

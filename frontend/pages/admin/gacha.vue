<template>
  <section class="ad-stack">
    <header class="ad-head"><h1>抽卡管理</h1><p class="ad-sub">维护常驻卡池、概率加成与钱包，查看抽取记录统计。</p></header>
    <nav class="ad-tabs gacha-tabs" aria-label="抽卡管理工具">
      <button v-for="(label, key) in tabs" :key="key" @click="navigateTo({ path: '/admin/gacha', query: { tab: key } })" :aria-pressed="tab === key">{{ label }}</button>
    </nav>
    <AdminGachaCards v-if="tab === 'cards'" />
    <AdminGachaPool v-else-if="tab === 'pool'" />
    <AdminGachaBoosts v-else-if="tab === 'boosts'" />
    <AdminGachaWallet v-else-if="tab === 'wallet'" />
    <AdminGachaStats v-else />
  </section>
</template>

<script setup lang="ts">
useHead({ title: '抽卡管理 · 管理中心' })
const route = useRoute()
const tabs = { cards: '卡片库', pool: '卡池设置', boosts: '概率加成', wallet: '钱包调整', stats: '数据统计' }
const tab = computed(() => typeof route.query.tab === 'string' && Object.hasOwn(tabs, route.query.tab) ? route.query.tab : 'cards')
</script>

<style scoped>
@media(max-width: 600px) {
  .gacha-tabs { display: grid; width: 100%; grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .gacha-tabs button { padding-inline: 0; font-size: 12px; white-space: normal; }
}
</style>

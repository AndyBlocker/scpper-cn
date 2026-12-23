<template>
  <!-- 同一个词在不同作品里的原句，一行一句，词对齐在同一列 -->
  <ul class="kc">
    <li v-for="x in kwic.lines" :key="x.wid">
      <NuxtLink :to="`/page/${x.wid}`" target="_blank" class="kc-q"><span>{{ x.a }}</span><mark>{{ kwic.word }}</mark><span>{{ x.b }}</span></NuxtLink>
      <p class="kc-s"><NuxtLink :to="`/page/${x.wid}`" target="_blank" tabindex="-1">{{ x.sub || x.title }}</NuxtLink><small><Annual2026People :people="x.authors.slice(0, 3)" />{{ x.authors.map(a => a.name).join('、') }}</small></p>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { A26Site } from '~/composables/useAnnual2026'

defineProps<{ kwic: NonNullable<A26Site['kwic']> }>()
</script>

<style scoped>
.kc { flex: 1; list-style: none; margin: 0; padding: 20px var(--mx) 64px; display: grid; align-content: space-between; gap: 18px; }
.kc a { color: inherit; text-decoration: none; }
.kc-q { display: block; font-family: var(--a26-disp); font-size: 19px; font-weight: 900; line-height: 1.5; }
.kc mark { margin: 0 2px; padding: 1px 5px 2px; white-space: nowrap; background: #F2C94C; color: #0E0E0E; }
.kc-s { margin: 3px 0 0; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; font-size: 12px; font-weight: 700; }
.kc-s small { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; opacity: .72; }
/* 手机上只留 8 句，一屏放得下 */
@media (max-width: 959px) { .kc li:nth-child(n + 9) { display: none; } }
@media (min-width: 960px) {
  .kc { padding: 22px var(--mx) 44px; gap: 0; }
  .kc li { display: grid; grid-template-columns: minmax(0, 1fr) clamp(190px, 21vw, 340px); gap: 28px; align-items: center; padding: 4px 0; }
  /* 左边右对齐、右边左对齐，中间的词落在同一条竖线上 */
  .kc-q { display: grid; grid-template-columns: 16.4em auto minmax(0, 1fr); align-items: center; font-size: clamp(14px, 1.5vw, 27px); line-height: 1.25; white-space: nowrap; }
  .kc-q span:first-child { text-align: right; }
  .kc mark { margin: 0 .16em; padding: .24em .42em .3em; }
  .kc li:hover mark { background: #fff; }
  .kc-s { margin: 0; flex-direction: column; align-items: flex-start; gap: 1px; font-size: 14px; line-height: 1.35; }
  .kc-s > a { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
</style>

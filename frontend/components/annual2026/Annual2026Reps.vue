<template>
  <!-- 代表作：带图标的排成色块，不带图标的一词一行 -->
  <ul class="rp" :class="tiles ? 'tl' : 'rw'">
    <li v-for="(x, i) in items" :key="x.k" :style="tiles ? { background: TILE[i % TILE.length]![0], color: TILE[i % TILE.length]![1] } : undefined">
      <p class="rp-k"><i v-if="x.icon" aria-hidden="true">{{ x.icon }}</i><b>{{ x.k }}</b></p>
      <ol>
        <li v-for="w in x.works" :key="w.to">
          <p><NuxtLink :to="w.to" target="_blank">{{ w.t }}<em v-if="w.t2">{{ w.t2 }}</em></NuxtLink><small><Annual2026People v-if="w.by" :people="w.by" />{{ w.s }}</small></p>
          <span class="num">{{ w.v }}</span>
        </li>
      </ol>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { A26Row } from '~/composables/useAnnual2026'
import { PAL } from '~/composables/useAnnual2026'

const props = defineProps<{ items: { k: string; icon?: string; works: A26Row[] }[] }>()
const tiles = computed(() => props.items.some(x => x.icon))
// 三列、两列、一列排开时，相邻两格都不同色
const TILE: [string, string][] = [[PAL.yellow, PAL.ink], [PAL.navy, PAL.white], [PAL.pink, PAL.ink], [PAL.sky, PAL.ink], [PAL.orange, PAL.ink], [PAL.white, PAL.ink], [PAL.ink, PAL.white], ['#EFE6D6', PAL.ink], [PAL.violet, PAL.ink]]
</script>

<style scoped>
.num { font-family: var(--a26-num); }
.rp, .rp ol { list-style: none; margin: 0; padding: 0; }
.rp a { color: inherit; text-decoration: none; }
.rp a:hover { text-decoration: underline; text-underline-offset: 3px; }
.rp-k { margin: 0; font-family: var(--a26-disp); font-weight: 900; line-height: 1.1; }
.rp ol li { display: flex; align-items: center; gap: 12px; }
.rp ol p { flex: 1; min-width: 0; margin: 0; font-family: var(--a26-disp); font-size: 15px; font-weight: 900; line-height: 1.35; overflow-wrap: anywhere; }
.rp em { margin-left: .45em; font-family: var(--a26-sans); font-style: normal; font-size: .84em; font-weight: 700; opacity: .76; }
.rp small { display: flex; align-items: center; gap: 6px; margin-top: 1px; font-family: var(--a26-sans); font-size: 12px; font-weight: 700; opacity: .8; }
.rp ol span.num { font-size: 18px; font-weight: 900; }

.tl { display: grid; }
.tl > li { padding: 20px 18px 22px; }
.tl .rp-k { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; font-size: 30px; }
.tl .rp-k i { font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif; font-size: 46px; font-style: normal; line-height: 1.1; }
.tl ol { display: grid; gap: 11px; }

.rw { display: grid; gap: 24px; }
.rw .rp-k { font-size: 34px; }
.rw ol li { padding: 8px 0; border-bottom: 2px solid currentColor; }

@media (min-width: 960px) {
  .rp ol p { font-size: 17px; }
  .rp small { font-size: 13px; }
  .rp ol span.num { font-size: 22px; }
  .tl { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .tl > li { padding: 26px 28px 30px; }
  .tl .rp-k { font-size: 38px; margin-bottom: 16px; }
  .tl .rp-k i { font-size: 62px; }
  .tl ol { gap: 14px; }
  .rw > li { display: grid; grid-template-columns: 2.4em minmax(0, 1fr); column-gap: 22px; align-items: start; }
  .rw { gap: 26px; --k: clamp(34px, 3.4vw, 54px); }
  .rw > li { grid-template-columns: calc(var(--k) * 2.15) minmax(0, 1fr); }
  .rw .rp-k { font-size: var(--k); }
  .rw ol li:first-child { padding-top: 4px; }
}
</style>

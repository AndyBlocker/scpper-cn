<template>
  <!-- 作者 × 年份：格子里是那一年 +1 的篇数 -->
  <div v-if="b.ty === 'years'" class="yr" :style="{ '--n': b.cols.length }" role="table">
    <div class="yr-r yr-h" role="row"><span role="columnheader" aria-label="作者" /><span v-for="y in b.cols" :key="y" class="num" role="columnheader" :aria-label="`${y} 年`"><i>{{ String(y).slice(0, 2) }}</i>{{ String(y).slice(2) }}</span></div>
    <div v-for="r in b.items" :key="r.p.name" class="yr-r" role="row">
      <NuxtLink :to="`/user/${r.p.wid}`" target="_blank" class="who" role="rowheader"><Annual2026People :people="[r.p]" :size="34" /><span>{{ r.p.name }}</span></NuxtLink>
      <span v-for="(n, i) in r.cells" :key="i" class="yr-c num" :class="{ no: !n }" :style="n ? { '--a': `${Math.round(30 + 70 * Math.sqrt(n / max))}%` } : undefined" role="cell">{{ n || '' }}</span>
    </div>
  </div>

  <!-- 读者 × 作品：发布当天来过的涂色 -->
  <div v-else class="cm" data-tip>
    <div v-for="r in b.items" :key="r.p.name" class="cm-r">
      <NuxtLink :to="`/user/${r.p.wid}`" target="_blank" class="who"><Annual2026People :people="[r.p]" :size="34" /><span>{{ r.p.name }}</span></NuxtLink>
      <div class="cm-c" :class="{ many: b.works.length > 40 }" :style="{ '--n': b.works.length }" aria-hidden="true">
        <i v-for="(w, i) in b.works" :key="w[1]" :class="{ on: r.hits.includes(i) }" @pointermove="onMove($event, () => tipOf(w))" @pointerleave="onLeave" @click="onClick($event, () => tipOf(w))" />
      </div>
      <b class="num">{{ r.hits.length }}<small>篇</small></b>
    </div>
    <Annual2026Tip :tip="tip" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { A26TieBlock } from '~/composables/useAnnual2026'
import { useAnnual2026Tip } from '~/composables/useAnnual2026Tip'

const props = defineProps<{ b: A26TieBlock }>()
const { tip, onMove, onLeave, onClick } = useAnnual2026Tip()
const max = computed(() => (props.b.ty === 'years' ? Math.max(1, ...props.b.items.flatMap(r => r.cells)) : 1))
const tipOf = (w: [string, number]) => ({ t: w[0], to: `/page/${w[1]}` })
</script>

<style scoped>
.num { font-family: var(--a26-num); }
.who { min-width: 0; display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; font-size: 15px; font-weight: 900; }
.who > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.who:hover > span:last-child { text-decoration: underline; text-underline-offset: 3px; }

/* 手机上名字单独一行，格子占满宽度 */
.yr-r { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 3px; align-items: center; padding: 10px 0; border-bottom: 2px solid currentColor; }
.yr-r > :first-child { grid-column: 1 / -1; margin-bottom: 5px; }
.yr-h { padding: 0 0 6px; font-size: 13px; font-weight: 800; text-align: center; }
.yr-h > :first-child { display: none; }
.yr-h i { display: none; font-style: normal; }
.yr-c { height: 34px; display: grid; place-items: center; border-radius: 5px; background: color-mix(in srgb, #f07b5a var(--a), #fff); color: #0e0e0e; font-size: 15px; font-weight: 900; }
.yr-c.no { background: #f0f0f0; }

.cm { position: relative; }
.cm-r { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 14px; align-items: center; padding: 11px 0; border-bottom: 2px solid currentColor; }
.cm-r b { grid-column: 2; grid-row: 1; font-size: 20px; font-weight: 900; white-space: nowrap; }
.cm-r small { margin-left: 3px; font-family: var(--a26-disp); font-size: 12px; }
.cm-c { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 17px)); }
.cm-c i { box-sizing: border-box; height: 20px; border: solid transparent; border-width: 1px 2px 1px 0; background: #e6e6e6; background-clip: padding-box; }
.cm-c i.on { background-color: #3fae7e; }
.cm-c.many { display: flex; flex-wrap: wrap; }
.cm-c.many i { width: 9px; height: 13px; }

@media (min-width: 900px) {
  .yr-r { grid-template-columns: minmax(120px, 200px) repeat(var(--n), minmax(0, 1fr)); gap: 4px; }
  .yr-r > :first-child { grid-column: 1; margin-bottom: 0; padding-right: 10px; }
  .yr-h > :first-child { display: block; }
  .yr-h i { display: inline; }
  .yr-c { height: 40px; font-size: 17px; }
  .cm-r { grid-template-columns: minmax(110px, 190px) minmax(0, 1fr) auto; }
  .cm-r b { grid-column: 3; }
  .cm-c { grid-column: 2; grid-row: 1; }
}
</style>

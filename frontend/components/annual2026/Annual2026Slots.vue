<template>
  <!-- 一千个编号按真实顺序排：手机一行 25 个，电脑一行 50 个，行首标百位 -->
  <div class="so">
    <ul class="so-lg"><li v-for="l in o.legend" :key="l.k"><i :class="{ o: l.c === 'none' }" :style="{ background: l.c === 'none' ? undefined : l.c }" />{{ l.k }}<b v-if="l.n != null" class="num">{{ fmtInt(l.n) }}</b></li></ul>
    <div v-for="g in GRIDS" :key="g.id" class="so-g" :class="g.id" data-tip>
      <div class="so-n num" aria-hidden="true"><span v-for="i in 10" :key="i">{{ o.start + (i - 1) * 100 }}</span></div>
      <svg :viewBox="`0 0 ${g.cols} ${1000 / g.cols}`" role="img" :aria-label="o.legend.map(l => `${l.k}${l.n ?? ''}`).join('，')" @pointermove="onMove($event, e => pick(e, g.cols))" @pointerleave="onLeave" @click="onClick($event, e => pick(e, g.cols))">
        <path v-for="p in paths(g.cols)" :key="p.k" :d="p.d" :class="p.k" :style="{ fill: p.c }" />
      </svg>
      <Annual2026Tip :tip="tip" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { A26Open } from '~/composables/useAnnual2026'
import { fmtInt } from '~/composables/useAnnual2026'
import { useAnnual2026Tip } from '~/composables/useAnnual2026Tip'

const props = defineProps<{ o: Extract<A26Open, { ty: 'slots' }> }>()
const { tip, onMove, onLeave, onClick } = useAnnual2026Tip()
const GRIDS = [{ id: 'nar', cols: 25 }, { id: 'wid', cols: 50 }]
const TOP = 5

const byNo = computed(() => new Map(props.o.slots.map(s => [s[0] - props.o.start, s])))
const top = computed(() => new Set([...props.o.slots].filter(s => s[3]).sort((a, b) => b[2] - a[2]).slice(0, TOP).map(s => s[0] - props.o.start)))

// 每种状态合成一条 path，不为一千个格子各建一个节点
function paths(cols: number) {
  const d: Record<string, string[]> = { empty: [], old: [], new: [], top: [] }
  for (let i = 0; i < 1000; i++) {
    const s = byNo.value.get(i)
    const x = i % cols
    const y = Math.floor(i / cols)
    const k = !s ? 'empty' : top.value.has(i) ? 'top' : s[3] ? 'new' : 'old'
    const m = k === 'empty' ? 0.16 : 0.07
    const w = 1 - 2 * m
    d[k]!.push(`M${x + m} ${y + m}h${w.toFixed(2)}v${w.toFixed(2)}h-${w.toFixed(2)}z`)
  }
  const c = props.o.legend.map(l => l.c)
  return [{ k: 'empty', c: 'none' }, { k: 'old', c: c[1]! }, { k: 'new', c: c[0]! }, { k: 'top', c: c[3]! }].map(x => ({ ...x, d: d[x.k]!.join('') }))
}

function pick(ev: MouseEvent, cols: number) {
  const b = (ev.currentTarget as SVGElement).getBoundingClientRect()
  const x = Math.floor(((ev.clientX - b.left) / b.width) * cols)
  const y = Math.floor(((ev.clientY - b.top) / b.height) * (1000 / cols))
  const s = x >= 0 && x < cols && y >= 0 ? byNo.value.get(y * cols + x) : undefined
  if (!s) return null
  const sub = props.o.subs[s[0]]
  return { t: `SCP-CN-${s[0]}${sub ? ` ${sub}` : ''}`, s: s[4], v: `${s[2] >= 0 ? '+' : '−'}${fmtInt(Math.abs(s[2]))}`, to: `/page/${s[1]}` }
}
</script>

<style scoped>
.so { padding: 20px var(--mx) 64px; }
.so-lg { list-style: none; margin: 0 0 20px; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 14px; font-weight: 700; }
.so-lg li { display: flex; align-items: center; gap: 7px; }
.so-lg i { width: 14px; height: 14px; border-radius: 3px; }
.so-lg i.o { box-sizing: border-box; border: 1.5px solid rgba(255, 255, 255, .45); }
.so-lg b { font-size: 17px; font-weight: 900; }
.so-g { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 10px; }
.so-g.wid { display: none; }
.so-n { display: grid; grid-template-rows: repeat(10, 1fr); font-size: 11px; font-weight: 800; line-height: 1.2; opacity: .8; }
.so-g svg { display: block; width: 100%; height: auto; cursor: pointer; }
.so-g path.empty { stroke: rgba(255, 255, 255, .3); stroke-width: .07; }
@media (min-width: 960px) {
  .so { padding: 26px var(--mx) 72px; }
  .so-lg { font-size: 17px; gap: 8px 30px; margin-bottom: 26px; }
  .so-lg i { width: 18px; height: 18px; }
  .so-lg b { font-size: 24px; }
  .so-g.nar { display: none; }
  .so-g.wid { display: grid; column-gap: 18px; }
  .so-n { font-size: 17px; }
}
</style>

<template>
  <!-- 链接关系：大圆是被链接的作品，小点是链接它的新作；坐标在生成数据时算好，横屏和竖屏各一套 -->
  <div class="nt">
    <ul class="nt-lg">
      <li><i class="big" />被链接的作品<small>数字是次数</small></li>
      <li><i class="big n" />今年的新作</li>
      <li><i />链接它们的新作<small>颜色代表类别</small></li>
    </ul>
    <div v-for="g in LAYOUTS" :key="g" class="nt-g" :class="g" :style="{ aspectRatio: `${net[g].w} / ${net[g].h}` }" data-tip>
      <svg :viewBox="`0 0 ${net[g].w} ${net[g].h}`" aria-hidden="true">
        <path v-for="(d, c) in edges[g]" :key="c" :d="d" :class="{ on: on.has(c) }" />
        <circle v-for="(p, i) in net[g].nodes" :key="i" :cx="p[0]" :cy="p[1]" :r="net[g].dot * .5" :fill="COLORS[net.nodes[i]![1]]" :class="{ off: on.size && !net.nodes[i]![3].some(h => on.has(h)) }" @pointermove="onMove($event, () => node(i))" @pointerleave="onLeave" @click="onClick($event, () => node(i))" />
      </svg>
      <NuxtLink v-for="(h, i) in net.hubs" :key="h.wid" :to="`/page/${h.wid}`" target="_blank" class="nt-c" :class="{ n: h.new, off: on.size && !on.has(i) }" :style="{ left: `${(net[g].hubs[i]![0] / net[g].w) * 100}%`, top: `${(net[g].hubs[i]![1] / net[g].h) * 100}%`, '--d': `${((net[g].hubs[i]![2] * 2) / net[g].w) * 100}cqw`, '--len': Math.max(2.6, Math.min(5.2, width(h.label))) }" @pointerenter="on = new Set([i])" @pointerleave="on = new Set()">
        <span>{{ h.label }}</span><b class="num">{{ h.n }}</b>
      </NuxtLink>
      <Annual2026Tip :tip="tip" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { A26Links } from '~/composables/useAnnual2026'
import { CAT_COLORS, CAT_ORDER, PAL } from '~/composables/useAnnual2026'
import { useAnnual2026Tip } from '~/composables/useAnnual2026Tip'

const props = defineProps<{ net: A26Links }>()
const { tip, onMove, onLeave, onClick } = useAnnual2026Tip()
const LAYOUTS = ['tall', 'wide'] as const
const COLORS = CAT_ORDER.map(c => CAT_COLORS[c] || PAL.gray)
const on = ref(new Set<number>())
const width = (t: string) => Array.from(t).reduce((a, ch) => a + (/[\u2E80-\u9FFF]/.test(ch) ? 1 : 0.62), 0)
/** 每个大圆的连线合成一条 path，悬停时整组变亮 */
const edges = computed(() => {
  const make = (g: 'tall' | 'wide') => props.net.hubs.map((_, h) => props.net.nodes.map((n, i) => (n[3].includes(h) ? `M${props.net[g].hubs[h]![0]} ${props.net[g].hubs[h]![1]}L${props.net[g].nodes[i]![0]} ${props.net[g].nodes[i]![1]}` : '')).join(''))
  return { tall: make('tall'), wide: make('wide') }
})
function node(i: number) {
  const n = props.net.nodes[i]!
  return { t: n[2], s: `链接了 ${n[3].map(h => props.net.hubs[h]!.label).join('、')}`, to: `/page/${n[0]}` }
}
</script>

<style scoped>
.nt { flex: 1; padding: 18px 10px 48px; display: flex; flex-direction: column; }
.nt-lg { list-style: none; margin: 0 0 18px; padding: 0 10px; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; font-weight: 700; }
.nt-lg li { display: flex; align-items: center; gap: 7px; }
.nt-lg i { width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(90deg, #5bbde6 50%, #f2c94c 50%); }
.nt-lg i.big { width: 20px; height: 20px; background: #fff; }
.nt-lg i.n { background: #f07b5a; }
.nt-lg small { font-size: 12px; opacity: .7; }
.nt-g { position: relative; container-type: inline-size; width: 100%; margin: 0 auto; }
.nt-g.wide { display: none; }
.nt-g svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.nt-g path { fill: none; stroke: #fff; stroke-width: .7; opacity: .2; transition: opacity .15s; }
.nt-g path.on { opacity: .85; }
.nt-g circle { cursor: pointer; transition: opacity .15s; }
.nt-g circle.off { opacity: .22; }
.nt-c { position: absolute; width: var(--d); height: var(--d); transform: translate(-50%, -50%); box-sizing: border-box; border-radius: 50%; background: #fff; color: #0e0e0e; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; text-decoration: none; transition: opacity .15s; }
.nt-c.n { background: #f07b5a; }
.nt-c.off { opacity: .35; }
.nt-c span { max-width: 86%; font-family: var(--a26-num); font-size: calc(var(--d) * .8 / var(--len)); font-weight: 900; line-height: 1.12; letter-spacing: -.02em; overflow-wrap: anywhere; }
.nt-c b { font-size: calc(var(--d) * .3); font-weight: 900; line-height: 1.05; letter-spacing: -.04em; }
@media (min-width: 960px) {
  .nt { position: relative; padding: 18px max(28px, calc(var(--mx) - 60px)) 28px var(--mx); justify-content: center; }
  .nt-lg { position: absolute; left: var(--mx); bottom: 36px; margin: 0; padding: 0; flex-direction: column; font-size: 15px; }
  .nt-g.tall { display: none; }
  .nt-g.wide { display: block; width: auto; height: min(calc(100svh - 100px), 900px); margin: 0 0 0 auto; }
}
</style>

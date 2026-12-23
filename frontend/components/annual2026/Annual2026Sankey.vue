<template>
  <!-- 桑葚图：每列一组节点，带子的粗细是数量；横屏和竖屏各算一套坐标，字号不随画布缩放 -->
  <div class="sk" data-tip>
    <svg v-for="g in views" :key="g.id" :viewBox="`0 0 ${g.w} ${g.h}`" :class="g.id" role="img" :aria-label="label">
      <path v-for="(l, i) in g.links" :key="i" :d="l.d" :stroke="l.c" :stroke-width="l.t" :class="{ on: hot === l.id, dim: hot && hot !== l.id && !l.ends.includes(hot) }" @pointerenter="hot = l.id" @pointermove="onMove($event, () => l.tip)" @pointerleave="hot = ''; onLeave()" @click="onClick($event, () => l.tip)" />
      <g v-for="n in g.nodes" :key="n.id" @pointerenter="hot = n.id" @pointerleave="hot = ''">
        <rect :x="n.x" :y="n.y" :width="g.nw" :height="n.t" :fill="n.c" />
        <text :x="n.lx" :y="n.y + n.t / 2" :text-anchor="n.end ? 'end' : 'start'" :class="{ two: n.two }">
          <tspan :x="n.lx" :dy="n.two ? '-.3em' : '.35em'">{{ n.k }}</tspan><tspan class="v" :x="n.two ? n.lx : undefined" :dx="n.two ? undefined : 7" :dy="n.two ? '1.15em' : undefined">{{ n.v }}</tspan>
        </text>
      </g>
    </svg>
    <Annual2026Tip :tip="tip" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { A26Flow } from '~/composables/useAnnual2026'
import { useAnnual2026Tip } from '~/composables/useAnnual2026Tip'

const props = defineProps<{ flow: A26Flow; colors: string[][]; names: string[][]; fmt: (n: number) => string; unit: string }>()
const { tip, onMove, onLeave, onClick } = useAnnual2026Tip()
const hot = ref('')
const label = computed(() => props.flow.links.flatMap((ls, k) => layer(k).map(([a, b, n]) => `${props.names[k]![a]}到${props.names[k + 1]![b]} ${n} ${props.unit}`)).join('，'))
/** 只有两列时 links 直接是一层，三列时每两列之间一层 */
const layers = computed(() => (typeof props.flow.links[0]?.[0] === 'number' ? [props.flow.links] : props.flow.links) as [number, number, number][][])
function layer(k: number) { return layers.value[k] || [] }

function layout(id: 'wide' | 'tall', w: number, h: number, side: number, nw: number, gap: number) {
  const cols = props.flow.cols.length
  const sum = props.flow.cols.map((c, k) => c.map((_, i) => Math.max(
    layer(k).reduce((a, l) => a + (l[0] === i && k < cols - 1 ? l[2] : 0), 0),
    k ? layer(k - 1).reduce((a, l) => a + (l[1] === i ? l[2] : 0), 0) : 0
  )))
  const pad = 8
  const ky = Math.min(...sum.map(s => (h - 2 * pad - gap * (s.length - 1)) / (s.reduce((a, x) => a + x, 0) || 1)))
  const x = (k: number) => side + ((w - 2 * side - nw) * k) / (cols - 1)
  const y = sum.map((s) => {
    let at = (h - s.reduce((a, v) => a + v * ky, 0) - gap * (s.length - 1)) / 2
    return s.map((v) => { const t = at; at += v * ky + gap; return t })
  })
  const nodes = sum.flatMap((s, k) => s.map((v, i) => {
    const t = v * ky
    const last = k === cols - 1
    const out = id === 'wide' && (last || k === 0) // 横屏时首尾两列的字放在图外
    const end = out ? k === 0 : last
    return { id: `${k}-${i}`, k: props.names[k]![i]!, v: props.fmt(v), x: x(k), y: y[k]![i]!, t: Math.max(1.5, t), c: props.colors[k]![i]!, two: t > (id === 'wide' ? 46 : 34), end, lx: end ? x(k) - 9 : x(k) + nw + 9 }
  }))
  const links = layers.value.flatMap((ls, k) => {
    const o = y[k]!.slice()
    const q = y[k + 1]!.slice()
    const by = [...ls].sort((a, b) => a[0] - b[0] || a[1] - b[1])
    // 终点一侧按来源排序，带子互相不交叉
    const inAt = new Map<string, number>()
    for (const [a, b, n] of [...ls].sort((p, r) => p[1] - r[1] || p[0] - r[0])) { inAt.set(`${a}-${b}`, q[b]!); q[b]! += n * ky }
    return by.map(([a, b, n]) => {
      const t = n * ky
      const y0 = o[a]! + t / 2
      o[a]! += t
      const y1 = inAt.get(`${a}-${b}`)! + t / 2
      const x0 = x(k) + nw
      const x1 = x(k + 1)
      const m = (x0 + x1) / 2
      return { id: `${k}:${a}-${b}`, ends: [`${k}-${a}`, `${k + 1}-${b}`], t: Math.max(.6, t), c: props.colors[k]![a]!, d: `M${x0.toFixed(1)} ${y0.toFixed(1)}C${m.toFixed(1)} ${y0.toFixed(1)} ${m.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`, tip: { t: `${props.names[k]![a]} → ${props.names[k + 1]![b]}`, v: props.fmt(n) } }
    })
  })
  return { id, w, h, nw, nodes, links }
}
const views = computed(() => [layout('tall', 360, 520, 0, 10, 14), layout('wide', 1168, 560, 176, 20, 16)])
</script>

<style scoped>
.sk { position: relative; flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 22px 15px 56px; }
.sk svg { display: block; width: 100%; height: auto; overflow: visible; }
.sk .wide { display: none; }
.sk path { fill: none; opacity: .62; transition: opacity .15s; }
.sk path.on { opacity: .95; }
.sk path.dim { opacity: .16; }
.sk text { fill: currentColor; font: 900 12.5px var(--a26-disp); pointer-events: none; }
.sk .v { font: 900 13px var(--a26-num); }
@media (min-width: 960px) {
  .sk { padding: 10px var(--mx) 56px; }
  .sk svg { max-height: calc(100svh - 330px); min-height: 420px; }
  .sk .tall { display: none; }
  .sk .wide { display: block; }
  .sk text { font-size: 19px; }
  .sk .v { font-size: 19px; }
}
</style>

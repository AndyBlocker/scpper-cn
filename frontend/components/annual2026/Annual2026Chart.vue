<template>
  <!-- 占比：每块的角度对应数量；够大的块直接写名字，图例写数值 -->
  <div v-if="b.ty === 'pie'" class="pi" :class="{ out: b.out }">
    <svg :viewBox="b.out ? '-150 -128 300 256' : '-101 -101 202 202'" role="img" :aria-label="b.items.map(x => `${x.k} ${x.label}`).join('，')">
      <path v-for="s in pie" :key="s.k" :d="s.d" :fill="s.c" />
      <template v-if="b.out">
        <text v-for="s in pie" :key="s.k" :x="s.ox" :y="s.oy" :text-anchor="s.anchor" class="o"><tspan>{{ s.k }}</tspan><tspan class="v" dx="3">{{ s.label }}</tspan></text>
      </template>
      <template v-else>
        <text v-for="s in pie.filter(x => x.share >= .1)" :key="s.k" :x="s.x" :y="s.y" :fill="ink(s.c)" class="i">{{ s.k }}</text>
      </template>
    </svg>
    <ul v-if="!b.out" class="lg"><li v-for="s in b.items" :key="s.k"><i :style="{ background: s.c }" /><span>{{ s.k }}</span><b class="num">{{ s.label }}</b></li></ul>
  </div>

  <!-- 流图：每条带子是一类，厚度是当月篇数 -->
  <div v-else-if="b.ty === 'stream' && stream" class="sm" :style="{ '--ht': `${b.ht || 400}px` }" role="img" :aria-label="b.items.map(x => `${x.k} ${x.v.join('、')}`).join('；')">
    <ul class="sm-lg"><li v-for="x in b.items" :key="x.k"><i :style="{ background: x.c }" />{{ x.k }}<b v-if="month >= 0" class="num">{{ x.v[month] }}</b></li><li v-if="month >= 0" class="t">{{ b.labels[month] }} 月 <b class="num">{{ b.items.reduce((a, x) => a + x.v[month]!, 0) }}</b></li></ul>
    <div class="sm-p" @pointerleave="month = -1">
      <svg viewBox="0 0 1100 400" preserveAspectRatio="none" aria-hidden="true"><path v-for="a in stream" :key="a.k" :d="a.d" :fill="a.c" /></svg>
      <span v-for="a in stream.filter(x => x.t >= .1)" :key="a.k" class="sm-k" :class="{ s: a.x < .06, e: a.x > .94 }" :style="{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }">{{ a.k }}<b class="num">{{ fmtInt(a.n) }}</b></span>
      <div class="sm-h"><i v-for="(_, i) in b.labels" :key="i" :class="{ on: month === i }" @pointerenter="month = i" @click="month = i" /></div>
    </div>
    <div class="ax"><span v-for="l in b.labels" :key="l">{{ l }}</span></div>
  </div>

  <!-- 两年对比：圆的面积是篇数，空心圈是去年 -->
  <div v-else-if="b.ty === 'orbs'" class="ob">
    <p class="ob-lg"><span><i class="a" />{{ b.aLabel }}</span><span><i />{{ b.bLabel }}</span></p>
    <ul>
      <li v-for="x in b.items" :key="x.k" :style="{ '--b': Math.sqrt(x.b / orbMax).toFixed(4), '--a': Math.sqrt(x.a / orbMax).toFixed(4), '--m': Math.sqrt(Math.max(x.a, x.b) / orbMax).toFixed(4) }">
        <span class="ob-c"><i :style="{ background: x.c }" /><i class="a" /></span>
        <span class="ob-t">{{ x.k }}<b class="num">{{ fmtInt(x.b) }}</b><small class="num">{{ fmtInt(x.a) }}</small></span>
      </li>
    </ul>
  </div>

  <!-- 多条折线：横轴是一年，右端直接写名字 -->
  <div v-else-if="b.ty === 'curves'" class="cu">
    <div class="cu-p">
      <i v-for="g in curves.grid" :key="g.v" class="cu-g" :style="{ top: `${g.y}%` }"><b class="num">{{ g.v }}</b></i>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path v-for="l in curves.lines" :key="l.to" :d="l.d" :stroke="l.c" /></svg>
      <NuxtLink v-for="l in curves.lines" :key="l.to" :to="l.to" target="_blank" :style="{ top: `calc(${l.y}% + ${l.dy}px)` }"><i :style="{ background: l.c }" /><span>{{ l.t }}</span><b class="num">{{ l.v }}</b></NuxtLink>
    </div>
    <div class="ax"><span v-for="l in b.labels" :key="l">{{ l }}</span></div>
  </div>

  <!-- 一条折线：看高低起伏，点上写数值 -->
  <div v-else-if="b.ty === 'bend'" class="be" role="img" :aria-label="b.items.map(x => `${x.k} ${x.label}`).join('，')">
    <div class="be-p">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline :points="bend.map(p => `${p.x},${p.y}`).join(' ')" /></svg>
      <span v-for="p in bend" :key="p.k" :style="{ left: `${p.x}%`, top: `${p.y}%` }"><b class="num">{{ p.label }}</b></span>
    </div>
    <div class="ax" :style="{ '--n': b.items.length }"><span v-for="x in b.items" :key="x.k">{{ x.k }}</span></div>
  </div>

  <!-- 纸堆：一张纸是固定的字数 -->
  <div v-else-if="b.ty === 'sheets'" class="sh">
    <div v-for="(x, i) in b.items" :key="x.k">
      <b class="num">{{ x.label }}</b>
      <p><i v-for="j in x.n" :key="j" :style="{ background: x.c, translate: `${((i * 5 + j * 7) % 9) - 4}px 0` }" /></p>
      <span>{{ x.k }}</span>
    </div>
  </div>

  <!-- 书脊：一根是一篇 -->
  <div v-else-if="b.ty === 'spines'" class="sp">
    <div v-for="x in b.items" :key="x.k">
      <p>{{ x.k }}<b class="num">{{ fmtInt(x.n) }}</b></p>
      <span aria-hidden="true"><i v-for="j in x.n" :key="j" :style="{ background: x.c, height: `${19 + ((j * 7) % 10)}px` }" /></span>
    </div>
  </div>

  <!-- 一圈是 100% -->
  <ul v-else-if="b.ty === 'gauges'" class="ga">
    <li v-for="x in b.items" :key="x.k">
      <svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="40" /><circle r="40" pathLength="100" :style="{ stroke: x.c }" :stroke-dasharray="`${x.v * 100} 100`" transform="rotate(-90)" /><text class="num">{{ x.label }}</text></svg>
      <span>{{ x.k }}</span>
    </li>
  </ul>

  <!-- 对话气泡：字越大，说的次数越多 -->
  <ul v-else-if="b.ty === 'says'" class="sa">
    <li v-for="(x, i) in b.items" :key="x.k" :style="{ '--s': scale(x.n, b.items), background: SAY[i % SAY.length]![0], color: SAY[i % SAY.length]![1] }"><span>{{ x.k }}</span><b class="num">{{ fmtInt(x.n) }}</b></li>
  </ul>

  <!-- 书架：书名是词，越高出现得越多 -->
  <ul v-else-if="b.ty === 'shelf'" class="sf">
    <li v-for="(x, i) in b.items" :key="x.k" :style="{ '--s': scale(x.n, b.items), '--len': Math.max(2, width(x.k)) }"><span :style="{ background: BOOK[i % BOOK.length]![0], color: BOOK[i % BOOK.length]![1] }"><em>{{ x.k }}</em><b class="num">{{ short(x.n) }}</b></span></li>
    <li class="fill" aria-hidden="true" />
  </ul>

  <!-- 年轮：从里到外由旧到新，每一圈的面积是占比 -->
  <div v-else-if="b.ty === 'rings'" class="ri">
    <svg viewBox="-101 -101 202 202" aria-hidden="true"><circle v-for="r in rings" :key="r.k" :r="r.r" :fill="r.c" /></svg>
    <ul class="lg"><li v-for="x in b.items" :key="x.k"><i :style="{ background: x.c }" /><span>{{ x.k }}</span><b class="num">{{ x.label }}</b></li></ul>
  </div>

  <!-- 年份表：一行十年，圆的面积是篇数 -->
  <div v-else-if="b.ty === 'decades'" class="de" data-tip>
    <span /><span v-for="d in 10" :key="d" class="de-c num">{{ d - 1 }}</span>
    <template v-for="r in decades" :key="r.y">
      <span class="de-y num">{{ r.y }}</span>
      <span v-for="c in r.cells" :key="c.y" class="de-d" @pointermove="c.n && onMove($event, () => ({ t: `${c.y} 年`, v: `${c.n} 篇` }))" @pointerleave="onLeave" @click="c.n && onClick($event, () => ({ t: `${c.y} 年`, v: `${c.n} 篇` }))"><i v-if="c.n" :class="{ hi: c.hi }" :style="{ width: `${c.d}%` }" /></span>
    </template>
    <Annual2026Tip :tip="tip" />
  </div>

  <ul v-else-if="b.ty === 'zoo'" class="zo">
    <li v-for="x in b.items" :key="x[1]" :style="{ '--s': Math.sqrt(x[2] / (b.items[0]?.[2] || 1)).toFixed(3) }"><i aria-hidden="true">{{ x[0] }}</i><span>{{ x[1] }}</span><b class="num">{{ x[2] }}</b></li>
  </ul>

  <!-- 配图主色：先按色相排，每一小列再按明暗排，最后是黑白灰 -->
  <div v-else-if="b.ty === 'swatches'" class="sw" data-tip>
    <div @pointermove="onMove($event, swatch)" @pointerleave="onLeave" @click="onClick($event, swatch)"><i v-for="(c, i) in swatches" :key="i" :data-i="i" :style="{ background: `#${c[0]}` }" /></div>
    <Annual2026Tip :tip="tip" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { A26ChartBlock } from '~/composables/useAnnual2026'
import { fmtInt, fmtWan } from '~/composables/useAnnual2026'
import { useAnnual2026Tip } from '~/composables/useAnnual2026Tip'

const props = defineProps<{ b: A26ChartBlock }>()
const { tip, onMove, onLeave, onClick } = useAnnual2026Tip()

const width = (t: string) => Array.from(t).reduce((a, ch) => a + (/[\u2E80-\u9FFF]/.test(ch) ? 1 : 0.62), 0)
const short = (n: number) => (n >= 10000 ? fmtWan(n) : fmtInt(n))
/** 深色块上用白字 */
const ink = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)); return r! * .3 + g! * .59 + b! * .11 < 120 ? '#fff' : '#0e0e0e' }
/** 0–1，按数量的平方根插值 */
function scale(n: number, items: { n: number }[]) {
  const v = items.map(x => Math.sqrt(x.n))
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  return hi > lo ? ((Math.sqrt(n) - lo) / (hi - lo)).toFixed(3) : '0.5'
}
const SAY = [['#0e0e0e', '#fff'], ['#fff', '#0e0e0e'], ['#5bbde6', '#0e0e0e'], ['#fff', '#0e0e0e'], ['#f07b5a', '#0e0e0e']]
const BOOK = [['#fff', '#0e0e0e'], ['#0e0e0e', '#fff'], ['#f2c94c', '#0e0e0e'], ['#f07b5a', '#0e0e0e'], ['#1b2440', '#fff'], ['#5bbde6', '#0e0e0e'], ['#f29bc4', '#0e0e0e'], ['#3fae7e', '#0e0e0e']]

const pie = computed(() => {
  const b = props.b
  if (b.ty !== 'pie') return []
  const sum = b.items.reduce((a, x) => a + x.v, 0) || 1
  const R = b.out ? 92 : 100
  const T = 2 * Math.PI
  // 名字写在圆外时把最小的几块转到正左边，那里上下有地方排字
  const tail = b.out ? b.items.slice(-6).reduce((a, x) => a + x.v, 0) / sum : 0
  let at = b.out ? T * (.75 + tail / 2) : 0
  let lastR = -999
  let lastL = 999
  const arcs = b.items.map((x) => { const a0 = at; at += (x.v / sum) * T; return { x, a0, a1: at, m: ((a0 + at) / 2) % T } })
  // 按角度顺序排标签：右侧从上往下，左侧从下往上
  return arcs.sort((p, q) => p.m - q.m).map(({ x, a0, a1, m }) => {
    const share = x.v / sum
    const p = (r: number, t: number) => `${(r * Math.sin(t)).toFixed(2)} ${(-r * Math.cos(t)).toFixed(2)}`
    // 图外的标签：同一侧上下至少隔开 13
    const right = m <= Math.PI
    let oy = -(R + 13) * Math.cos(m) + 4
    if (b.out) {
      if (right) { oy = Math.max(oy, lastR + 13); lastR = oy } else { oy = Math.min(oy, lastL - 13); lastL = oy }
    }
    const reach = Math.max(R + 8, 0)
    const inside = Math.min(1, Math.abs(oy - 4) / reach)
    const ox = (right ? 1 : -1) * Math.max(8, reach * Math.sqrt(1 - inside * inside))
    return { ...x, share, d: `M0 0L${p(R, a0)}A${R} ${R} 0 ${share > .5 ? 1 : 0} 1 ${p(R, a1)}Z`, x: R * .64 * Math.sin(m), y: -R * .64 * Math.cos(m) + 4, ox, oy, anchor: right ? 'start' : 'end' }
  })
})

const month = ref(-1)
const stream = computed(() => {
  const b = props.b
  if (b.ty !== 'stream') return null
  const n = b.labels.length
  const tot = Array.from({ length: n }, (_, i) => b.items.reduce((a, x) => a + (x.v[i] || 0), 0))
  const k = 384 / Math.max(1, ...tot)
  const base = tot.map(t => 200 - (t * k) / 2)
  const X = (i: number) => (1100 * i) / (n - 1)
  const curve = (ys: number[], rev = false) => {
    const pts = ys.map((y, i) => [X(i), y] as const)
    if (rev) pts.reverse()
    return pts.map(([x, y], i) => { if (!i) return `${x.toFixed(1)} ${y.toFixed(1)}`; const [px, py] = pts[i - 1]!; const m = ((px + x) / 2).toFixed(1); return `C${m} ${py.toFixed(1)} ${m} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}` }).join('')
  }
  return b.items.map((x) => {
    const top = base.slice()
    x.v.forEach((v, i) => { base[i]! += v * k })
    const at = x.v.reduce((a, v, i) => (v > x.v[a]! ? i : a), 0)
    return { k: x.k, c: x.c, d: `M${curve(top)}L${curve(base.slice(), true)}Z`, n: x.v.reduce((a, v) => a + v, 0), t: (x.v[at]! * k) / 400, x: at / (n - 1), y: (top[at]! + base[at]!) / 800 }
  })
})

const orbMax = computed(() => (props.b.ty === 'orbs' ? Math.max(1, ...props.b.items.flatMap(x => [x.a, x.b])) : 1))

const curves = computed(() => {
  const b = props.b
  if (b.ty !== 'curves') return { grid: [], lines: [] }
  const top = Math.max(1, ...b.items.flatMap(x => x.s)) * 1.04
  const y = (v: number) => 100 - (v / top) * 100
  const step = top > 400 ? 200 : top > 150 ? 100 : 50
  const lines = b.items.map((l) => {
    const end = b.days - 1
    const pts = l.s.map((v, i) => `${((Math.min(end, l.from + i * l.step) / end) * 1000).toFixed(1)} ${y(v).toFixed(2)}`)
    return { ...l, d: `M${pts.join('L')}`, y: y(l.s[l.s.length - 1] || 0), dy: 0 }
  })
  // 右端的名字至少隔开 22px（图高按 420px 估算）
  let last = -99
  for (const l of [...lines].sort((p, q) => p.y - q.y)) { const at = Math.max((l.y / 100) * 420, last + 22); l.dy = at - (l.y / 100) * 420; last = at }
  return { grid: Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => ({ v: i * step, y: y(i * step) })), lines }
})

const bend = computed(() => {
  const b = props.b
  if (b.ty !== 'bend') return []
  const v = b.items.map(x => x.v)
  const hi = Math.max(...v)
  const lo = Math.min(...v) - (hi - Math.min(...v)) * .35
  return b.items.map((x, i) => ({ ...x, x: ((i + .5) / b.items.length) * 100, y: 100 - ((x.v - lo) / (hi - lo || 1)) * 100 }))
})

const rings = computed(() => {
  const b = props.b
  if (b.ty !== 'rings') return []
  const sum = b.items.reduce((a, x) => a + x.v, 0) || 1
  let at = 0
  return b.items.map((x) => { at += x.v; return { ...x, r: 100 * Math.sqrt(at / sum) } }).reverse()
})

const decades = computed(() => {
  const b = props.b
  if (b.ty !== 'decades') return []
  const m = new Map(b.items)
  const max = Math.max(1, ...m.values())
  return Array.from({ length: 15 }, (_, r) => ({ y: 1900 + r * 10, cells: Array.from({ length: 10 }, (_, c) => { const y = 1900 + r * 10 + c; const n = m.get(y) || 0; return { y, n, hi: b.hi.includes(y), d: Math.max(12, 100 * Math.sqrt(n / max)).toFixed(1) } }) }))
})

const SW = 24
const swatches = computed(() => {
  const b = props.b
  if (b.ty !== 'swatches') return []
  const lum = (h: string) => [0, 2, 4].reduce((a, i, j) => a + Number.parseInt(h.slice(i, i + 2), 16) * [.3, .59, .11][j]!, 0)
  const part = (a: typeof b.color) => Array.from({ length: Math.ceil(a.length / SW) }, (_, i) => a.slice(i * SW, (i + 1) * SW).sort((p, q) => lum(q[0]) - lum(p[0]))).flat()
  return [...part(b.color), ...part(b.gray)]
})
function swatch(ev: MouseEvent) {
  const c = swatches.value[Number((ev.target as HTMLElement).dataset.i ?? -1)]
  return c ? { t: c[2], s: `#${c[0]}`, to: `/page/${c[1]}` } : null
}
</script>

<style scoped>
.num { font-family: var(--a26-num); }
.lg { list-style: none; margin: 0; padding: 0; display: grid; gap: 7px 22px; }
.lg li { display: flex; align-items: center; gap: 9px; font-size: 14px; font-weight: 700; }
.lg i { width: 14px; height: 14px; border-radius: 4px; flex: none; }
.lg span { flex: 1; white-space: nowrap; }
.lg b { font-size: 17px; font-weight: 900; }
.ax { display: grid; grid-template-columns: repeat(var(--n, 12), minmax(0, 1fr)); margin-top: 9px; font-size: 12px; font-weight: 800; text-align: center; }

.pi { display: grid; gap: 22px; }
.pi svg { width: min(100%, 330px); height: auto; margin: 0 auto; }
.pi path { stroke: var(--sf, #0e0e0e); stroke-width: 1.6; stroke-linejoin: round; }
.pi .i { font: 900 12px var(--a26-disp); text-anchor: middle; }
.pi .lg { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.pi.out { display: block; }
.pi.out svg { display: block; width: 100%; }
.pi .o { font: 900 10.5px var(--a26-disp); fill: currentColor; }
.pi .v { font: 900 8.5px var(--a26-num); }

.sm-lg { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 16px; min-height: 22px; font-size: 13px; font-weight: 700; }
.sm-lg li { display: flex; align-items: center; gap: 7px; }
.sm-lg i { width: 13px; height: 13px; border-radius: 4px; }
.sm-lg b { font-weight: 900; }
.sm-lg .t { margin-left: auto; }
.sm-p { position: relative; height: var(--ht); margin-top: 18px; }
.sm-p svg { display: block; width: 100%; height: 100%; }
.sm-k { position: absolute; transform: translate(-50%, -50%); color: #0e0e0e; font-family: var(--a26-disp); font-size: 17px; font-weight: 900; line-height: 1.1; text-align: center; white-space: nowrap; pointer-events: none; }
.sm-k.s { transform: translate(8px, -50%); }
.sm-k.e { transform: translate(calc(-100% - 8px), -50%); }
.sm-k b { display: block; font-size: 15px; }
.sm-h { position: absolute; inset: 0 calc(-50% / 11); display: grid; grid-template-columns: repeat(12, 1fr); }
.sm-h i { position: relative; }
.sm-h i.on::after { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: currentColor; }
.sm .ax { display: flex; justify-content: space-between; }

.ob ul { --u: min(56cqw, 330px); list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px 18px; }
.ob { container-type: inline-size; }
.ob-lg { margin: 0; display: flex; gap: 18px; font-size: 13px; font-weight: 800; }
.ob-lg span { display: flex; align-items: center; gap: 7px; }
.ob-lg i { width: 15px; height: 15px; border-radius: 50%; background: #5bbde6; }
.ob-lg .a { background: none; box-shadow: inset 0 0 0 2.5px currentColor; }
.ob li { display: flex; flex-direction: column; align-items: center; gap: 7px; min-width: 52px; }
.ob-c { position: relative; display: block; width: calc(var(--u) * var(--m)); height: calc(var(--u) * var(--m)); }
.ob-c i { position: absolute; left: 50%; bottom: 0; width: calc(var(--u) * var(--b)); height: calc(var(--u) * var(--b)); border-radius: 50%; transform: translateX(-50%); }
.ob-c .a { width: calc(var(--u) * var(--a)); height: calc(var(--u) * var(--a)); box-sizing: border-box; border: 2.5px solid currentColor; }
.ob-t { font-family: var(--a26-disp); font-size: 15px; font-weight: 900; line-height: 1.2; text-align: center; }
.ob-t b { display: block; font-size: 20px; }
.ob-t small { font-size: 12px; font-weight: 800; opacity: .65; }

.cu { --r: 142px; }
.cu-p { position: relative; height: 420px; margin: 10px var(--r) 0 30px; }
.cu-p svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.cu path { fill: none; stroke-width: 4; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.cu-g { position: absolute; left: 0; right: 0; height: 1px; background: color-mix(in srgb, currentColor 18%, transparent); }
.cu-g b { position: absolute; right: calc(100% + 7px); top: -.65em; font-size: 11px; font-style: normal; font-weight: 800; }
.cu a { position: absolute; left: calc(100% + 7px); width: calc(var(--r) - 7px); display: flex; align-items: center; gap: 5px; transform: translateY(-50%); color: inherit; font-family: var(--a26-disp); font-size: 11px; font-weight: 900; line-height: 1.2; text-decoration: none; }
.cu a:hover span { text-decoration: underline; text-underline-offset: 3px; }
.cu a i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.cu a span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cu a b { font-size: 12px; }
.cu .ax { display: flex; justify-content: space-between; margin: 10px var(--r) 0 30px; }

.be-p { position: relative; height: 190px; margin: 40px 0 0; }
.be svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.be polyline { fill: none; stroke: currentColor; stroke-width: 5; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
.be-p span { position: absolute; width: 20px; height: 20px; margin: -10px 0 0 -10px; box-sizing: border-box; border: 4px solid currentColor; border-radius: 50%; background: #fff; }
.be-p b { position: absolute; bottom: calc(100% + 7px); left: 50%; transform: translateX(-50%); font-size: 17px; font-weight: 900; }
.be .ax { margin-top: 26px; }

.sh { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 14px; align-items: end; text-align: center; padding: 0 4px; }
.sh b { font-size: 15px; font-weight: 900; }
.sh p { margin: 8px 0 9px; display: grid; gap: 2px; }
.sh i { height: 7px; border-radius: 1.5px; }
.sh span { font-size: 13px; font-weight: 900; white-space: nowrap; }

.sp { display: grid; gap: 15px; }
.sp p { margin: 0 0 4px; display: flex; align-items: baseline; justify-content: space-between; font-family: var(--a26-disp); font-size: 15px; font-weight: 900; }
.sp p b { font-size: 17px; }
.sp span { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 4px 2px; }
.sp i { width: 5px; border-radius: 1px 1px 0 0; }

.ga { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px 12px; }
.ga li { text-align: center; font-size: 13px; font-weight: 900; }
.ga svg { display: block; width: min(100%, 132px); margin: 0 auto 5px; }
.ga circle { fill: none; stroke-width: 13; stroke: color-mix(in srgb, currentColor 13%, transparent); }
.ga text { fill: currentColor; font-size: 19px; font-weight: 900; text-anchor: middle; dominant-baseline: central; }

.sa { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: flex-end; gap: 13px 11px; }
.sa li { display: inline-flex; align-items: baseline; gap: 7px; max-width: 100%; box-sizing: border-box; padding: calc(7px + var(--s) * 9px) calc(13px + var(--s) * 13px); border-radius: 24px 24px 24px 4px; }
.sa li:nth-child(3n + 2) { border-radius: 24px 24px 4px 24px; }
.sa span { font-family: var(--a26-disp); font-size: calc(17px + var(--s) * 27px); font-weight: 900; line-height: 1.2; overflow-wrap: anywhere; }
.sa b { font-size: 12px; font-weight: 800; opacity: .75; }

.sf { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: flex-end; row-gap: 24px; }
.sf li { border-bottom: 9px solid #0e0e0e; padding: 0 2px; }
.sf li.fill { flex: 1 0 0; align-self: flex-end; padding: 0; }
.sf li > span { --f: calc(17px + var(--s) * 17px); display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 10px; box-sizing: border-box; height: max(calc(112px + var(--s) * 128px), calc(var(--f) * var(--len) * 1.1 + 52px)); padding: 12px 9px 9px; border-radius: 3px 3px 0 0; }
.sf em { writing-mode: vertical-rl; font-family: var(--a26-disp); font-size: var(--f); font-style: normal; font-weight: 900; line-height: 1.15; white-space: nowrap; }
.sf b { font-size: 11px; font-weight: 800; }

.ri { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 26px; align-items: center; }
.ri circle { stroke: #fff; stroke-width: 1.6; }

.de { position: relative; max-width: 470px; display: grid; grid-template-columns: 42px repeat(10, minmax(0, 1fr)); align-items: center; }
.de-c { padding-bottom: 5px; font-size: 12px; font-weight: 800; text-align: center; }
.de-y { font-size: 13px; font-weight: 900; }
.de-d { aspect-ratio: 1; display: grid; place-items: center; }
.de-d i { aspect-ratio: 1; border-radius: 50%; background: currentColor; }
.de-d i.hi { background: #f07b5a; }

.zo { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; align-items: flex-end; gap: 14px 20px; }
.zo li { display: grid; justify-items: center; line-height: 1.15; }
.zo i { font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif; font-size: calc(24px + var(--s) * 58px); font-style: normal; line-height: 1.15; }
.zo span { font-family: var(--a26-disp); font-size: calc(12px + var(--s) * 9px); font-weight: 900; }
.zo b { font-size: calc(12px + var(--s) * 9px); font-weight: 900; }

.sw { position: relative; }
.sw > div:first-child { display: grid; grid-template-columns: repeat(24, minmax(0, 1fr)); }
.sw i { aspect-ratio: 1; cursor: pointer; }
.sw i:hover { outline: 2.5px solid #fff; z-index: 1; }

@media (min-width: 960px) {
  .pi .i { font-size: 11.5px; }
  .pi:not(.out) { grid-template-columns: minmax(0, 5fr) minmax(0, 4fr); align-items: center; gap: 28px; }
  .pi:not(.out) .lg { grid-template-columns: minmax(0, 1fr); }
  .sm-k { font-size: 24px; }
  .sm-k b { font-size: 20px; }
  .ax { font-size: 14px; }
  .cu { --r: 300px; }
  .cu a { gap: 9px; font-size: 16px; }
  .cu a i { width: 12px; height: 12px; }
  .cu a b { font-size: 18px; }
  .cu-g b { font-size: 13px; }
  .be-p { height: 240px; }
  .be-p b { font-size: 23px; }
  .ga { gap: 28px 16px; }
  .ga li { font-size: 15px; }
  .ri { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
  .lg li { font-size: 15px; }
  .zo { gap: 22px 38px; }
  .zo i { font-size: calc(34px + var(--s) * 104px); }
  .zo span, .zo b { font-size: calc(15px + var(--s) * 13px); }
  .sw > div:first-child { grid-template-columns: none; grid-template-rows: repeat(24, auto); grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
}
</style>

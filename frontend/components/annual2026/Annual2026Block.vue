<template>
  <div class="blk" :class="`t-${b.ty}`">
    <!-- 主数字：一句话引出大数字 -->
    <template v-if="b.ty === 'hero'">
      <p class="hero-k">{{ b.label }}</p>
      <p v-if="b.big" class="hero-v">
        <span class="big num">{{ b.big }}</span><span v-if="b.unit" class="unit">{{ b.unit }}</span><span v-if="b.chip" class="chip num">{{ b.chip }}</span>
      </p>
      <p v-if="b.sub" class="hero-sub">
        <template v-for="(seg, i) in subSegs" :key="i"><mark v-if="seg.m" :style="{ background: b.markBg }">{{ seg.t }}</mark><template v-else>{{ seg.t }}</template></template>
      </p>
    </template>

    <div v-else-if="b.ty === 'h'" class="h">
      <span class="h-t">{{ b.text }}</span><span v-if="b.note" class="h-n">{{ b.note }}</span>
    </div>

    <p v-else-if="b.ty === 'text'" class="tx">{{ b.text }}</p>

    <div v-else-if="b.ty === 'grid'" class="gd" :class="b.size" :style="{ '--cols': b.cols || 2, '--wcols': b.wcols || b.cols || 2 }">
      <div v-for="g in b.items" :key="g.k">
        <div class="gd-v num">{{ g.v }}<span v-if="g.u" class="gd-u">{{ g.u }}</span></div>
        <div class="gd-k"><i v-if="g.dot" class="gd-dot" :style="{ background: g.dot }" />{{ g.k }}</div>
        <div v-if="g.d" class="gd-d">{{ g.d }}</div>
      </div>
    </div>

    <div v-else-if="b.ty === 'panel'" class="pn" :style="{ background: b.bg, color: b.fg }">
      <p class="pn-k">{{ b.k }}</p>
      <p class="pn-v">
        <span class="pn-big num">{{ b.v }}</span><span v-if="b.u" class="pn-u">{{ b.u }}</span>
        <NuxtLink v-if="b.note && b.to" :to="b.to" class="pn-note">{{ b.note }}</NuxtLink>
        <span v-else-if="b.note" class="pn-note">{{ b.note }}</span>
      </p>
    </div>

    <!-- 面积图：峰值处直接标注 -->
    <div v-else-if="b.ty === 'line' && line" class="ln" role="img" :aria-label="b.tag">
      <div class="ln-plot">
        <svg :viewBox="`0 0 ${line.n - 1} 100`" preserveAspectRatio="none" aria-hidden="true">
          <polygon :points="line.area" class="ln-area" />
          <polyline :points="line.pts" class="ln-line" />
        </svg>
        <span class="ln-tag" :class="line.align" :style="{ left: `${line.px}%` }">{{ b.tag }}</span>
        <i class="ln-tick" :style="{ left: `${line.px}%`, height: `calc(18px + ${line.py}% )` }" />
      </div>
      <div class="axis-l"><span v-for="l in b.labels" :key="l">{{ l }}</span></div>
    </div>

    <!-- 上下对称柱：轴上原创、轴下翻译 -->
    <div v-else-if="b.ty === 'mirror'" class="mr" role="img" :aria-label="b.items.map(m => `${m.k} 原创 ${m.up} 翻译 ${m.dn}`).join('，')">
      <p class="mr-side">原创 ↑</p>
      <div class="mr-row up">
        <div v-for="m in b.items" :key="m.k" class="mr-col">
          <span class="mr-n num">{{ fmtInt(m.up) }}</span>
          <i class="bar-y up" :style="{ height: `calc((100% - 18px) * ${m.up / mirrorMax})`, background: m.c }" />
        </div>
      </div>
      <div class="mr-axis"><span v-for="m in b.items" :key="m.k">{{ m.k }}</span></div>
      <div class="mr-row dn">
        <div v-for="m in b.items" :key="m.k" class="mr-col">
          <i class="bar-y dn" :style="{ height: `calc((100% - 18px) * ${m.dn / mirrorMax})`, background: m.c }" />
          <span class="mr-n num">{{ fmtInt(m.dn) }}</span>
        </div>
      </div>
      <p class="mr-side">翻译 ↓</p>
    </div>

    <!-- 竖条：最高的一根涂黑并标注 -->
    <div v-else-if="b.ty === 'vbars'" class="vb" :style="{ '--n': b.items.length, '--ht': `${b.ht || 180}px` }" role="img" :aria-label="b.tag">
      <div class="vb-plot">
        <i v-for="(v, i) in b.items" :key="i" class="bar-y up" :style="{ height: `${Math.max(1.5, (v.v / vMax) * 100)}%`, background: v.c }" />
        <span class="vb-tag" :class="tagAlign(b.tagAt, b.items.length)" :style="tagPos(b.tagAt, b.items.length)">{{ b.tag }}</span>
      </div>
      <div class="vb-labels"><span v-for="(l, i) in b.labels" :key="i">{{ l }}</span></div>
    </div>

    <div v-else-if="b.ty === 'hbars'" class="hb">
      <template v-for="h in b.items" :key="h.k">
        <span class="hb-k">{{ h.k }}</span>
        <span class="hb-track"><i class="bar-x" :style="{ width: `${Math.max(1, (h.v / hMax) * 100)}%`, background: h.c }" /></span>
        <span class="hb-v num">{{ h.label }}</span>
      </template>
    </div>

    <!-- 两年对比：细条去年、粗条今年，第一行直接标年份 -->
    <div v-else-if="b.ty === 'pairs'" class="pr">
      <div v-for="(p, i) in b.items" :key="p.k" class="pr-row">
        <div class="pr-head"><span>{{ p.k }}</span><span class="num">{{ p.label }}</span></div>
        <div class="pr-bar a"><i class="bar-x" :style="{ width: `calc((100% - 44px) * ${p.a / pMax})` }" /><em v-if="i === 0">{{ b.aLabel }}</em></div>
        <div class="pr-bar b"><i class="bar-x" :style="{ width: `calc((100% - 44px) * ${p.b / pMax})`, background: p.c }" /><em v-if="i === 0">{{ b.bLabel }}</em></div>
      </div>
    </div>

    <div v-else-if="b.ty === 'stack'" class="st">
      <div class="st-bar" role="img" :aria-label="b.items.map(s => `${s.k} ${s.label}`).join('，')">
        <i v-for="s in b.items" :key="s.k" :style="{ flexBasis: `${s.v * 100}%`, background: s.c }" />
      </div>
      <ul class="st-legend">
        <li v-for="s in b.items" :key="s.k"><i :style="{ background: s.c }" /><span>{{ s.k }}</span><b class="num">{{ s.label }}</b></li>
      </ul>
    </div>

    <ol v-else-if="b.ty === 'list'" class="ls">
      <li v-for="(r, i) in b.items" :key="i">
        <span v-if="r.n" class="ls-n num">{{ r.n }}</span>
        <i v-if="r.c" class="ls-dot" :style="{ background: r.c }" />
        <span class="ls-t">
          <NuxtLink v-if="r.to" :to="r.to">{{ r.t }}</NuxtLink><span v-else>{{ r.t }}</span>
          <small v-if="r.s">{{ r.s }}</small>
        </span>
        <span class="ls-v num">{{ r.v }}</span>
      </li>
    </ol>

    <div v-else-if="b.ty === 'tl'" class="tl">
      <div class="tl-axis"><span v-for="t in b.ticks" :key="t.t" :style="{ left: `${t.x * 100}%` }">{{ t.t }}</span></div>
      <div v-for="c in b.items" :key="c.k" class="tl-row">
        <div class="tl-k">{{ c.k }}</div>
        <div class="tl-track">
          <i class="tl-bar" :style="{ left: `${c.x0 * 100}%`, width: `${Math.max(1.4, (c.x1 - c.x0) * 100)}%`, background: c.c }" />
          <span class="tl-n num" :style="c.x1 > 0.78 ? { right: `calc(${(1 - c.x0) * 100}% + 6px)` } : { left: `calc(${c.x1 * 100}% + 6px)` }">{{ c.n }}</span>
        </div>
      </div>
    </div>

    <div v-else-if="b.ty === 'words'" class="wd">
      <div v-for="w in b.items" :key="w.k" class="wd-row">
        <div class="wd-top"><span class="wd-k">{{ w.k }}</span><span class="wd-x num">×{{ w.x }}</span></div>
        <div class="wd-s">{{ w.s }}</div>
      </div>
    </div>

    <div v-else-if="b.ty === 'dots'" class="dt" :style="{ '--cols': b.cols, '--wcols': b.wcols || b.cols }" aria-hidden="true">
      <i v-for="(c, i) in b.items" :key="i" :style="{ background: c }" />
    </div>

    <!-- 月历：一行一个月，一点一天 -->
    <div v-else-if="b.ty === 'cal'" class="cal" aria-hidden="true">
      <div v-for="r in calRows" :key="r.m" class="cal-row">
        <span class="cal-m num">{{ r.m }}月</span>
        <i v-for="(c, d) in r.cells" :key="d" :class="c" :style="c === 'hi' ? { background: b.color } : undefined" />
      </div>
    </div>

    <div v-else-if="b.ty === 'tokens'" class="tk">
      <div v-for="(t, i) in b.items" :key="i" class="tk-i" :style="{ background: t.bg, color: t.fg }">
        <span class="num">{{ t.t }}</span><small v-if="t.s">{{ t.s }}</small>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { A26Block } from '~/composables/useAnnual2026'
import { fmtInt } from '~/composables/useAnnual2026'

const props = defineProps<{ b: A26Block }>()

const subSegs = computed(() => {
  const b = props.b
  if (b.ty !== 'hero' || !b.sub) return []
  const i = b.mark ? b.sub.indexOf(b.mark) : -1
  if (!b.mark || i < 0) return [{ t: b.sub, m: false }]
  return [{ t: b.sub.slice(0, i), m: false }, { t: b.mark, m: true }, { t: b.sub.slice(i + b.mark.length), m: false }]
})

const line = computed(() => {
  const b = props.b
  if (b.ty !== 'line' || b.values.length < 2) return null
  const n = b.values.length
  const max = Math.max(...b.values) * 1.08
  const pts = b.values.map((v, i) => `${i},${(100 - (v / max) * 100).toFixed(2)}`).join(' ')
  const px = (b.peak / (n - 1)) * 100
  return {
    n, pts, area: `0,100 ${pts} ${n - 1},100`, px,
    py: (1 - (b.values[b.peak] ?? 0) / max) * 100,
    align: px < 14 ? 'start' : px > 86 ? 'end' : 'mid'
  }
})

const mirrorMax = computed(() => (props.b.ty === 'mirror' ? Math.max(1, ...props.b.items.flatMap(m => [m.up, m.dn])) : 1))
const vMax = computed(() => (props.b.ty === 'vbars' ? Math.max(1, ...props.b.items.map(v => v.v)) : 1))
const hMax = computed(() => (props.b.ty === 'hbars' ? (props.b.max ?? Math.max(1e-9, ...props.b.items.map(h => h.v))) : 1))
const pMax = computed(() => (props.b.ty === 'pairs' ? (props.b.max ?? Math.max(1e-9, ...props.b.items.flatMap(p => [p.a, p.b]))) : 1))

function tagAlign(i: number, n: number) {
  const x = (i + 0.5) / n
  return x < 0.14 ? 'start' : x > 0.86 ? 'end' : 'mid'
}
function tagPos(i: number, n: number) {
  const x = (i + 0.5) / n
  if (x > 0.86) return { right: `${((n - i - 1) / n) * 100}%` }
  if (x < 0.14) return { left: `${(i / n) * 100}%` }
  return { left: `${x * 100}%` }
}

const calRows = computed(() => {
  const b = props.b
  if (b.ty !== 'cal') return []
  const year = Number(b.start.slice(0, 4))
  const rows: { m: number; cells: string[] }[] = []
  let idx = 0
  for (let m = 0; m < 12; m++) {
    const dim = new Date(Date.UTC(year, m + 1, 0)).getUTCDate()
    const cells: string[] = []
    for (let d = 0; d < 31; d++) {
      const i = idx + d
      cells.push(d >= dim ? 'none' : i >= b.days.length ? 'future' : i === b.hi ? 'hi' : (b.days[i] ?? 0) > 0 ? 'on' : 'off')
    }
    idx += dim
    rows.push({ m: m + 1, cells })
  }
  return rows
})
</script>

<style scoped>
.blk { padding: 0 var(--gut, 20px); min-width: 0; }
.num { font-family: var(--a26-num); }

/* 版块之间的间距 */
.blk + .blk { margin-top: 28px; }
.blk + .t-h { margin-top: 44px; }
.t-h + .blk { margin-top: 14px; }
.t-h + .t-list { margin-top: 6px; }
.blk + .t-grid { margin-top: 24px; }
.t-hero + .blk { margin-top: 26px; }
.blk + .t-text { margin-top: 16px; }

/* 进入视口时浮现（不支持滚动时间线的浏览器直接显示终态） */
.blk { animation: a26-rise linear both; animation-timeline: view(); animation-range: entry 0% entry 70%; }
@keyframes a26-rise { from { opacity: 0; translate: 0 34px; } to { opacity: 1; translate: 0 0; } }

/* hero */
.hero-k { margin: 0; font-size: 16px; font-weight: 700; line-height: 1.45; }
.hero-v { margin: 6px 0 0; display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 8px; row-gap: 6px; }
.big { font-weight: 900; font-size: 96px; line-height: 1; letter-spacing: -.045em; font-variant-numeric: proportional-nums; }
.unit { font-family: var(--a26-disp); font-size: 24px; font-weight: 900; }
.chip { align-self: center; padding: 4px 11px; border-radius: 999px; background: #0e0e0e; color: #fff; font-size: 14px; font-weight: 800; }
.hero-sub { margin: 10px 0 0; font-size: 15px; font-weight: 700; line-height: 1.65; opacity: .86; max-width: 34em; }
.hero-sub mark { color: inherit; padding: 0 .2em; border-radius: 3px; }

/* 分节标题 */
.h { border-top: 3px solid currentColor; padding-top: 12px; display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.h-t { font-family: var(--a26-disp); font-size: 19px; font-weight: 900; }
.h-n { font-size: 12px; font-weight: 700; opacity: .7; text-align: right; }
.tx { margin: 0; font-size: 14px; font-weight: 500; line-height: 1.75; opacity: .85; }

/* 数字格 */
.gd { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); row-gap: 20px; column-gap: 14px; }
.gd-v { font-weight: 900; font-size: 30px; line-height: 1.1; overflow-wrap: anywhere; }
.gd.l .gd-v { font-size: 38px; }
.gd.s .gd-v { font-size: 26px; }
.gd-u { margin-left: 4px; font-family: var(--a26-disp); font-size: .5em; font-weight: 900; letter-spacing: 0; }
.gd-k { margin-top: 4px; font-size: 13px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
.gd-dot { width: 11px; height: 11px; border-radius: 50%; flex: none; }
.gd-d { margin-top: 1px; font-size: 12px; font-weight: 700; opacity: .7; }

/* 色块面板：手机上通栏 */
.t-panel { padding: 0; }
.pn { padding: 18px 20px 22px; }
.pn-k { margin: 0; font-size: 13px; font-weight: 700; }
.pn-v { margin: 2px 0 0; display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 8px; }
.pn-big { font-weight: 900; font-size: 40px; letter-spacing: -.02em; }
.pn-u { font-family: var(--a26-disp); font-size: 17px; font-weight: 900; }
.pn-note { font-size: 13px; font-weight: 700; opacity: .85; color: inherit; }
a.pn-note { text-decoration: underline; text-underline-offset: 3px; }

/* 面积图 */
.ln { --ht: 200px; }
.ln-plot { position: relative; height: var(--ht); padding-top: 34px; }
.ln-plot svg { display: block; width: 100%; height: calc(var(--ht) - 34px); overflow: visible; animation: a26-wipe linear both; animation-timeline: view(); animation-range: entry 30% cover 45%; }
.ln-area { fill: #5bbde6; }
.ln-line { fill: none; stroke: #0e0e0e; stroke-width: 1.6; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.ln-tag { position: absolute; top: 0; font-size: 12px; font-weight: 900; white-space: nowrap; }
.ln-tag.mid { transform: translateX(-50%); }
.ln-tag.end { transform: translateX(-100%); }
.ln-tick { position: absolute; top: 18px; width: 2px; margin-left: -1px; background: currentColor; max-height: calc(var(--ht) - 18px); }
.axis-l { display: flex; justify-content: space-between; margin-top: 8px; font-size: 11px; font-weight: 700; opacity: .75; }

/* 上下对称柱 */
.mr { --row: 130px; }
.mr-side { margin: 0; font-size: 12px; font-weight: 900; }
.mr-row { display: flex; gap: 8px; height: var(--row); }
.mr-row.up { align-items: flex-end; margin-top: 6px; }
.mr-row.dn { align-items: flex-start; margin-bottom: 6px; }
.mr-col { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; align-items: center; }
.mr-row.up .mr-col { justify-content: flex-end; }
.mr-n { font-size: 11px; font-weight: 800; line-height: 18px; }
.mr-row .bar-y { width: 100%; min-height: 3px; }
.mr-row.up .bar-y { border-radius: 6px 6px 0 0; }
.mr-row.dn .bar-y { border-radius: 0 0 6px 6px; opacity: .55; }
.mr-axis { display: flex; gap: 8px; border-top: 3px solid currentColor; border-bottom: 3px solid currentColor; padding: 6px 0; }
.mr-axis span { flex: 1; min-width: 0; text-align: center; font-size: 11px; font-weight: 900; white-space: nowrap; }

/* 竖条 */
.vb-plot { position: relative; height: var(--ht); margin-top: 26px; display: flex; align-items: flex-end; gap: clamp(2px, .6vw, 5px); }
.vb-plot .bar-y { flex: 1; min-width: 0; border-radius: 5px 5px 2px 2px; }
.vb-tag { position: absolute; top: -24px; font-size: 12px; font-weight: 900; white-space: nowrap; }
.vb-tag.mid { transform: translateX(-50%); }
.vb-labels { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: clamp(2px, .6vw, 5px); margin-top: 7px; font-size: 11px; font-weight: 700; opacity: .75; }
.vb-labels span { text-align: center; white-space: nowrap; overflow: visible; display: flex; justify-content: center; }

/* 横条 */
.hb { display: grid; grid-template-columns: minmax(72px, max-content) minmax(0, 1fr) auto; align-items: center; column-gap: 10px; row-gap: 10px; }
.hb-k { font-size: 13px; font-weight: 700; white-space: nowrap; }
.hb-track { height: 26px; display: block; }
.hb-track .bar-x { display: block; height: 100%; min-width: 6px; border-radius: 6px; }
.hb-v { min-width: 48px; text-align: right; font-weight: 800; font-size: 14px; }

/* 两年对比 */
.pr { display: flex; flex-direction: column; gap: 14px; }
.pr-head { display: flex; justify-content: space-between; font-size: 14px; font-weight: 900; gap: 12px; }
.pr-bar { display: flex; align-items: center; gap: 6px; }
.pr-bar .bar-x { display: block; flex: none; min-width: 3px; }
.pr-bar.a { margin-top: 5px; }
.pr-bar.a .bar-x { height: 7px; border-radius: 4px; background: currentColor; opacity: .22; }
.pr-bar.b { margin-top: 3px; }
.pr-bar.b .bar-x { height: 18px; border-radius: 5px; }
.pr-bar em { font-style: normal; font-size: 11px; font-weight: 800; opacity: .7; font-family: var(--a26-num); }

/* 堆叠条 */
.st-bar { display: flex; height: 52px; border-radius: 12px; overflow: hidden; box-shadow: inset 0 0 0 2px currentColor; animation: a26-wipe linear both; animation-timeline: view(); animation-range: entry 30% cover 45%; }
.st-bar i { flex-grow: 0; flex-shrink: 0; }
.st-legend { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 9px; }
.st-legend li { display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 700; }
.st-legend i { width: 14px; height: 14px; border-radius: 4px; flex: none; box-shadow: inset 0 0 0 1.5px currentColor; }
.st-legend span { flex: 1; }
.st-legend b { font-weight: 900; font-size: 17px; }

/* 排行 */
.ls { list-style: none; margin: 0; padding: 0; }
.ls li { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 2px solid currentColor; }
.ls-n { width: 22px; flex: none; font-weight: 900; font-size: 18px; }
.ls-dot { width: 12px; height: 12px; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .2); }
.ls-t { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ls-t > a, .ls-t > span { font-family: var(--a26-disp); font-size: 15px; font-weight: 900; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
.ls-t > a:hover { text-decoration: underline; text-underline-offset: 3px; }
.ls-t small { font-size: 12px; font-weight: 700; opacity: .7; }
.ls-v { font-weight: 900; font-size: 18px; white-space: nowrap; }

/* 时间轴 */
.tl-axis { position: relative; height: 22px; border-bottom: 2px solid currentColor; font-size: 11px; font-weight: 700; }
.tl-axis span { position: absolute; top: 0; opacity: .75; white-space: nowrap; }
.tl-row { margin-top: 10px; }
.tl-k { font-size: 13px; font-weight: 900; font-family: var(--a26-disp); }
.tl-track { position: relative; height: 22px; margin-top: 4px; }
.tl-bar { position: absolute; top: 0; bottom: 0; border-radius: 6px; min-width: 6px; transform-origin: left center; animation: a26-gx linear both; animation-timeline: view(); animation-range: entry 30% cover 40%; }
.tl-n { position: absolute; top: 50%; transform: translateY(-50%); font-size: 12px; font-weight: 900; white-space: nowrap; }

/* 词 */
.wd-row { padding: 12px 0; border-bottom: 3px solid currentColor; }
.wd-top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.wd-k { font-family: var(--a26-disp); font-size: 40px; font-weight: 900; line-height: 1.15; }
.wd-x { font-weight: 900; font-size: 28px; }
.wd-s { font-size: 12px; font-weight: 700; opacity: .75; }

/* 点阵 */
.dt { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 3px; animation: a26-drop linear both; animation-timeline: view(); animation-range: entry 20% cover 45%; }
.dt i { aspect-ratio: 1; border-radius: 50%; }

/* 月历 */
.cal { display: grid; gap: 3px; animation: a26-drop linear both; animation-timeline: view(); animation-range: entry 10% cover 45%; }
.cal-row { display: grid; grid-template-columns: 30px repeat(31, minmax(0, 1fr)); gap: 2px; align-items: center; }
.cal-m { font-size: 10px; font-weight: 800; opacity: .7; }
.cal i { aspect-ratio: 1; border-radius: 50%; }
.cal .on { background: currentColor; }
.cal .off { background: color-mix(in srgb, currentColor 11%, transparent); }
.cal .future { box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 18%, transparent); }
.cal .hi { box-shadow: 0 0 0 2px #fff, 0 0 0 3.5px currentColor; }

/* +1 方块 */
.tk { display: flex; flex-wrap: wrap; gap: 10px; }
.tk-i { width: 72px; height: 72px; border-radius: 18px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.tk-i span { font-weight: 900; font-size: 26px; }
.tk-i small { font-size: 11px; font-weight: 700; }

/* 条形生长 */
.bar-x { transform-origin: left center; animation: a26-gx linear both; animation-timeline: view(); animation-range: entry 40% cover 40%; }
.bar-y.up { transform-origin: bottom center; animation: a26-gy linear both; animation-timeline: view(); animation-range: entry 0% cover 40%; }
.bar-y.dn { transform-origin: top center; animation: a26-gy linear both; animation-timeline: view(); animation-range: entry 0% cover 30%; }
@keyframes a26-gx { from { transform: scaleX(0); } }
@keyframes a26-gy { from { transform: scaleY(0); } }
@keyframes a26-wipe { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes a26-drop { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }

@media (min-width: 960px) {
  .hero-k { font-size: 20px; }
  .big { font-size: clamp(96px, 8.6vw, 150px); }
  .unit { font-size: 30px; }
  .hero-sub { font-size: 17px; }
  .h-t { font-size: 22px; }
  .h-n { font-size: 13px; }
  .gd { grid-template-columns: repeat(var(--wcols), minmax(0, 1fr)); }
  .gd-v { font-size: 34px; }
  .gd.l .gd-v { font-size: 46px; }
  .gd.s .gd-v { font-size: 28px; }
  .gd-k { font-size: 14px; }
  .pn { padding: 22px 26px 26px; }
  .pn-big { font-size: 52px; }
  .ln { --ht: 250px; }
  .mr { --row: 170px; }
  .mr-n, .mr-axis span { font-size: 12.5px; }
  .hb-k { font-size: 14px; }
  .ls-t > a, .ls-t > span { font-size: 17px; }
  .wd-k { font-size: 54px; }
  .wd-x { font-size: 36px; }
  .dt { grid-template-columns: repeat(var(--wcols), minmax(0, 1fr)); gap: 4px; }
  .cal-row { gap: 4px; grid-template-columns: 36px repeat(31, minmax(0, 1fr)); }
  .cal { gap: 5px; }
  .cal-m { font-size: 11px; }
  .tk-i { width: 88px; height: 88px; border-radius: 20px; }
}

@media (prefers-reduced-motion: reduce) {
  .blk, .bar-x, .bar-y.up, .bar-y.dn, .st-bar, .ln-plot svg, .tl-bar, .dt, .cal { animation: none; }
}
</style>

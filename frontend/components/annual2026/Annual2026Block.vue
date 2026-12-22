<template>
  <div class="blk" :class="`t-${b.ty}`">
    <!-- 主数字：一句话引出大数字 -->
    <template v-if="b.ty === 'hero'">
      <p class="hero-k"><Annual2026People v-if="b.av && !b.text" :people="[b.av]" :size="30" />{{ b.label }}</p>
      <p v-if="b.av && b.text" class="hero-av"><Annual2026People :people="[b.av]" :size="76" /></p>
      <p v-if="b.big" class="hero-v">
        <NuxtLink v-if="b.to" :to="b.to" target="_blank" class="big" :class="b.text ? 'txt' : 'num'" :style="b.text ? { '--len': textLen(b.big) } : undefined">{{ b.big }}</NuxtLink>
        <span v-else class="big" :class="b.text ? 'txt' : 'num'" :style="b.text ? { '--len': textLen(b.big) } : undefined">{{ b.big }}</span><span v-if="b.unit" class="unit">{{ b.unit }}</span><span v-if="b.chip" class="chip num">{{ b.chip }}</span>
      </p>
      <p v-if="b.sub" class="hero-sub">
        <template v-for="(seg, i) in subSegs" :key="i"><mark v-if="seg.m" :style="{ background: b.markBg }">{{ seg.t }}</mark><template v-else>{{ seg.t }}</template></template>
      </p>
      <p v-if="b.by" class="hero-by"><Annual2026People :people="b.by" :size="32" />{{ b.by.map(p => p.name).join('、') }}</p>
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
        <NuxtLink v-if="b.note && b.to" :to="b.to" target="_blank" class="pn-note">{{ b.note }}</NuxtLink>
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
        <i v-for="m in line.marks" :key="m.x" class="ln-dot" :style="{ left: `${m.x}%`, top: `calc(34px + (100% - 34px) * ${m.y})` }" />
        <span class="ln-tag" :class="line.align" :style="{ left: `${line.px}%` }">{{ b.tag }}</span>
        <i class="ln-tick" :style="{ left: `${line.px}%`, height: `calc(18px + ${line.py}% )` }" />
      </div>
      <div class="axis-l"><span v-for="l in b.labels" :key="l">{{ l }}</span></div>
    </div>

    <!-- 上下对称柱：轴上原创、轴下翻译 -->
    <div v-else-if="b.ty === 'mirror'" class="mr" :style="{ '--up': mirrorUp, '--dn': mirrorDn }" role="img" :aria-label="b.items.map(m => `${m.k} 原创 ${m.up} 翻译 ${m.dn}`).join('，')">
      <p class="mr-side">原创 ↑</p>
      <div class="mr-row up">
        <div v-for="m in b.items" :key="m.k" class="mr-col">
          <span class="mr-n num">{{ fmtInt(m.up) }}</span>
          <i class="bar-y up" :style="{ height: `calc((100% - 18px) * ${m.up / mirrorUp})`, background: m.c }" />
        </div>
      </div>
      <div class="mr-axis"><span v-for="m in b.items" :key="m.k">{{ m.k }}</span></div>
      <div class="mr-row dn">
        <div v-for="m in b.items" :key="m.k" class="mr-col">
          <i class="bar-y dn" :style="{ height: `calc((100% - 18px) * ${m.dn / mirrorDn})`, background: m.c }" />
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

    <!-- 分段竖条：每月一根，段的颜色见图例 -->
    <div v-else-if="b.ty === 'vstack'" class="vb vs" :style="{ '--n': b.items.length, '--ht': `${b.ht || 180}px` }" role="img" :aria-label="b.tag">
      <ul class="vs-legend"><li v-for="l in b.legend" :key="l.k"><i :style="{ background: l.c }" />{{ l.k }}</li></ul>
      <div class="vb-plot">
        <div v-for="(col, i) in b.items" :key="i" class="bar-y up vs-col" :style="{ height: `${(colSum(col) / sMax) * 100}%` }">
          <i v-for="(g, j) in col" :key="j" :style="{ flexGrow: g.v, background: g.c, display: g.v ? undefined : 'none' }" />
        </div>
        <span class="vb-tag" :class="tagAlign(b.tagAt, b.items.length)" :style="tagPos(b.tagAt, b.items.length)">{{ b.tag }}</span>
      </div>
      <div class="vb-labels"><span v-for="(l, i) in b.labels" :key="i">{{ l }}</span></div>
    </div>

    <!-- 100 个方块 = 100% -->
    <div v-else-if="b.ty === 'hundred'" class="hd">
      <div class="hd-grid" aria-hidden="true"><i v-for="(c, i) in hundred" :key="i" :style="{ background: c }" /></div>
      <ul class="st-legend">
        <li v-for="s in b.items" :key="s.k"><i :style="{ background: s.c }" /><span>{{ s.k }}</span><b class="num">{{ s.label }}</b></li>
      </ul>
    </div>

    <div v-else-if="b.ty === 'hbars'" class="hb">
      <template v-for="h in b.items" :key="h.k">
        <span class="hb-k">{{ h.k }}</span>
        <span class="hb-track"><i class="bar-x" :style="{ width: `${Math.max(1, (h.v / hMax) * 100)}%`, background: h.c }" /></span>
        <span class="hb-v num">{{ h.label }}</span>
      </template>
    </div>

    <!-- 两年对比：上细条去年、下粗条今年 -->
    <div v-else-if="b.ty === 'pairs'" class="pr">
      <div class="pr-key" aria-hidden="true"><span><i class="a" />{{ b.aLabel }}</span><span><i class="b" />{{ b.bLabel }}</span></div>
      <div v-for="p in b.items" :key="p.k" class="pr-row">
        <span class="pr-k">{{ p.k }}</span>
        <span class="pr-bars">
          <i class="bar-x a" :style="{ width: `${(p.a / pMax) * 100}%` }" />
          <i class="bar-x b" :style="{ width: `${(p.b / pMax) * 100}%`, background: p.c }" />
        </span>
        <span class="pr-v num">{{ p.label }}</span>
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
        <Annual2026People v-if="r.av" :people="[r.av]" :size="36" />
        <span class="ls-t">
          <NuxtLink v-if="r.to" :to="r.to" target="_blank">{{ r.t }}<em v-if="r.t2">{{ r.t2 }}</em></NuxtLink><span v-else>{{ r.t }}</span>
          <small v-if="r.s"><Annual2026People v-if="r.by" :people="r.by" /><NuxtLink v-if="r.sTo" :to="r.sTo" target="_blank">{{ r.s }}</NuxtLink><template v-else>{{ r.s }}</template></small>
        </span>
        <span class="ls-v num">{{ r.v }}</span>
      </li>
    </ol>

    <!-- 并排的两组排行（手机上叠成一列） -->
    <div v-else-if="b.ty === 'duo'" class="du">
      <div v-for="c in b.cells" :key="c.text" class="du-c">
        <div class="h"><span class="h-t">{{ c.text }}</span><span v-if="c.note" class="h-n">{{ c.note }}</span></div>
        <ol class="ls">
          <li v-for="(r, i) in c.items" :key="i">
            <span v-if="r.n" class="ls-n num">{{ r.n }}</span>
            <i v-if="r.c" class="ls-dot" :style="{ background: r.c }" />
            <Annual2026People v-if="r.av" :people="[r.av]" :size="36" />
            <span class="ls-t">
              <NuxtLink v-if="r.to" :to="r.to" target="_blank">{{ r.t }}<em v-if="r.t2">{{ r.t2 }}</em></NuxtLink><span v-else>{{ r.t }}</span>
              <small v-if="r.s"><Annual2026People v-if="r.by" :people="r.by" /><NuxtLink v-if="r.sTo" :to="r.sTo" target="_blank">{{ r.s }}</NuxtLink><template v-else>{{ r.s }}</template></small>
            </span>
            <span class="ls-v num">{{ r.v }}</span>
          </li>
        </ol>
      </div>
    </div>

    <!-- 纵向时间轴：左边日期，中间一条线，右边内容 -->
    <ol v-else-if="b.ty === 'vtl'" class="vt">
      <li v-for="(r, i) in b.items" :key="i">
        <span class="vt-k num">{{ r.k }}</span>
        <i class="vt-dot" :style="{ background: r.c || '#fff' }" />
        <div class="vt-b">
          <p class="vt-t">
            <NuxtLink v-if="r.to" :to="r.to" target="_blank">{{ r.t }}<em v-if="r.t2">{{ r.t2 }}</em></NuxtLink><span v-else>{{ r.t }}</span>
            <b v-if="r.v" class="num">{{ r.v }}</b>
          </p>
          <p v-if="r.s" class="vt-s"><Annual2026People v-if="r.by" :people="r.by" /><NuxtLink v-if="r.sTo" :to="r.sTo" target="_blank">{{ r.s }}</NuxtLink><template v-else>{{ r.s }}</template></p>
          <NuxtLink v-if="r.img && r.to" :to="r.to" target="_blank" class="vt-img" tabindex="-1" aria-hidden="true"><img :src="r.img" alt="" loading="lazy" decoding="async"></NuxtLink>
          <p v-if="r.x" class="vt-x"><span>{{ r.x.k }}</span><NuxtLink :to="r.x.to" target="_blank">{{ r.x.t }}</NuxtLink><b class="num">{{ r.x.v }}</b></p>
        </div>
      </li>
    </ol>

    <!-- 面积图：格子越大篇数越多 -->
    <div v-else-if="b.ty === 'tree'" class="tr" :class="{ fill: b.fill }" role="img" :aria-label="b.items.map(t => `${t.k} ${t.n} 篇`).join('，')">
      <div v-for="t in treeCells" :key="t.k" :style="{ left: `${t.x}%`, top: `${t.y}%`, width: `${t.w}%`, height: `${t.h}%` }">
        <p :style="{ background: t.c, color: t.fg }"><span>{{ t.k }}</span><b class="num">{{ t.n }}</b></p>
      </div>
    </div>

    <ul v-else-if="b.ty === 'bubbles'" class="bb">
      <li v-for="(w, i) in b.items" :key="w.k" :class="{ top: i === 0 }" :style="{ '--d': Math.sqrt(w.n / (b.items[0]?.n || 1)).toFixed(3) }">
        <span>{{ w.k }}</span><b class="num">{{ fmtInt(w.n) }}</b>
      </li>
    </ul>

    <div v-else-if="b.ty === 'gallery'" class="ga" :style="{ '--cols': b.cols || 3 }">
      <figure v-for="g in b.items" :key="g.src">
        <NuxtLink :to="g.to" target="_blank"><img :src="g.src" :width="g.w" :height="g.h" :alt="g.t" loading="lazy" decoding="async"></NuxtLink>
        <figcaption><NuxtLink :to="g.to" target="_blank">{{ g.t }}</NuxtLink><span><Annual2026People v-if="g.by" :people="g.by" :size="18" />{{ g.s }}</span></figcaption>
      </figure>
    </div>

    <div v-else-if="b.ty === 'photos'" class="ph">
      <NuxtLink v-for="g in b.items" :key="g.src" :to="g.to" target="_blank" :style="{ '--r': (g.w / g.h).toFixed(3) }">
        <img :src="g.src" :width="g.w" :height="g.h" alt="" loading="lazy" decoding="async"><span>{{ g.t }}<small v-if="g.s"><Annual2026People v-if="g.by" :people="g.by" :size="16" />{{ g.s }}</small></span>
      </NuxtLink>
    </div>

    <div v-else-if="b.ty === 'avatars'" class="aw" :class="wallSize">
      <NuxtLink v-for="(p, i) in b.items" :key="p.wid ?? i" :to="`/user/${p.wid}`" target="_blank" :title="p.name" :class="{ big: i < b.big }">
        <img :src="`/api/avatar/${p.wid}`" width="100" height="100" :alt="p.name" loading="lazy" decoding="async" draggable="false">
      </NuxtLink>
      <span v-if="b.more > 0" class="aw-more num" :class="{ long: b.more > 999 }">+{{ fmtInt(b.more) }}</span>
    </div>

    <!-- 特色作品卡片 -->
    <div v-else-if="b.ty === 'feats'" class="fe" :class="`n${b.items.length}`" :style="{ '--fbg': b.bg, '--ffg': b.fg }">
      <NuxtLink v-for="f in b.items" :key="f.k" :to="f.to" target="_blank" :class="{ im: f.img }">
        <img v-if="f.img" :src="f.img" class="bgi" alt="" loading="lazy" decoding="async">
        <span class="fe-k">{{ f.k }}</span>
        <span class="fe-v num">{{ f.v }}<small>{{ f.u }}</small></span>
        <span class="fe-t">{{ f.t }}<em v-if="f.t2">{{ f.t2 }}</em></span>
        <span v-if="f.wall" class="fe-w"><Annual2026People :people="f.wall" :size="34" /></span>
        <span v-else-if="f.s" class="fe-s"><Annual2026People v-if="f.by" :people="f.by" />{{ f.s }}</span>
      </NuxtLink>
    </div>

    <!-- 单篇海报 -->
    <NuxtLink v-else-if="b.ty === 'poster'" :to="b.to" target="_blank" class="po" :class="{ im: b.img }" :style="b.img ? undefined : { background: b.bg, color: b.fg }">
      <img v-if="b.img" :src="b.img" class="bgi" alt="" loading="lazy" decoding="async">
      <span class="po-k">{{ b.k }}</span>
      <span class="po-t" :style="{ '--len': textLen(b.t) }">{{ b.t }}<em v-if="b.t2">{{ b.t2 }}</em></span>
      <span class="po-f"><span class="po-s"><Annual2026People v-if="b.by" :people="b.by" :size="34" />{{ b.s }}</span><b class="num">{{ b.v }}</b></span>
    </NuxtLink>

    <!-- 流行词：图片做底，词压在上面 -->
    <div v-else-if="b.ty === 'wcards'" class="wc">
      <figure v-for="w in b.items" :key="w.k" :class="{ im: w.src }" :style="{ background: w.src ? undefined : w.bg }">
        <img v-if="w.src" :src="w.src" class="bgi" :style="{ objectPosition: w.pos }" alt="" loading="lazy" decoding="async">
        <span class="wc-x num">{{ w.x }}</span>
        <figcaption>
          <p class="wc-k">{{ w.k }}</p>
          <p class="wc-n">{{ w.note }}</p>
          <p v-if="w.t && w.to" class="wc-s"><NuxtLink :to="w.to" target="_blank">{{ w.t }}</NuxtLink><span><Annual2026People v-if="w.by" :people="w.by" /><em>{{ w.s }}</em></span></p>
        </figcaption>
      </figure>
    </div>

    <!-- 流行语：原句 + 出处 -->
    <div v-else-if="b.ty === 'chat'" class="ch">
      <figure v-for="c in b.items" :key="c.k">
        <p class="ch-k">{{ c.k }}<b class="num">{{ c.x }}</b></p>
        <blockquote v-if="c.q">{{ c.q.split(c.k)[0] }}<mark>{{ c.k }}</mark>{{ c.q.split(c.k).slice(1).join(c.k) }}</blockquote>
        <figcaption v-if="c.t && c.to"><NuxtLink :to="c.to" target="_blank">《{{ c.t }}》</NuxtLink><span><Annual2026People v-if="c.by" :people="c.by" />{{ c.s }}</span></figcaption>
      </figure>
    </div>

    <!-- 词 + 倍数，字号随倍数变大 -->
    <ul v-else-if="b.ty === 'ratios'" class="ra">
      <li v-for="r in b.items" :key="r.k" :style="{ '--s': r.s }"><span>{{ r.k }}</span><b class="num">{{ r.x }}</b></li>
    </ul>

    <div v-else-if="b.ty === 'dots'" class="dt" :style="{ '--px': `${b.px}px` }" aria-hidden="true">
      <i v-for="(c, i) in b.items" :key="i" :style="{ background: c }" />
    </div>

    <!-- 月历：一行一个月，一点一天 -->
    <div v-else-if="b.ty === 'cal'" class="cal" aria-hidden="true">
      <div v-for="r in calRows" :key="r.m" class="cal-row">
        <span class="cal-m num">{{ r.m }}月</span>
        <i v-for="(c, d) in r.cells" :key="d" :class="c" :style="c === 'hi' ? { background: b.color } : undefined" />
      </div>
    </div>

    <!-- 词墙：字越大，数字越大 -->
    <ul v-else-if="b.ty === 'wall'" class="wl">
      <li v-for="w in b.items" :key="w.k" :style="{ '--s': wallScale(w.n, b.items) }">
        <span class="wl-k">{{ w.k }}</span><span class="wl-n num">{{ fmtInt(w.n) }}</span>
      </li>
    </ul>

    <!-- 还没有词的词墙：空白的词位 -->
    <div v-else-if="b.ty === 'blanks'" class="bk" aria-hidden="true">
      <i v-for="(w, i) in BLANKS" :key="i" :style="{ '--w': w[0], '--s': w[1] }" />
    </div>

    <!-- 一行一组词 -->
    <dl v-else-if="b.ty === 'kwrows'" class="kr">
      <div v-for="r in b.items" :key="r.k">
        <dt :style="{ color: r.c }">{{ r.k }}</dt>
        <dd><span v-for="w in r.words" :key="w">{{ w }}</span></dd>
      </div>
    </dl>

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
    n, pts, marks: (b.marks || []).map(i => ({ x: (i / (n - 1)) * 100, y: 1 - (b.values[i] ?? 0) / max })), area: `0,100 ${pts} ${n - 1},100`, px,
    py: (1 - (b.values[b.peak] ?? 0) / max) * 100,
    align: px < 14 ? 'start' : px > 86 ? 'end' : 'mid'
  }
})

// 大号文字（人名、词）按宽度估算字号：中文算 1 个字宽，拉丁字母约 0.6
const textLen = (t: string) => Array.from(t).reduce((a, ch) => a + (/[\u2E80-\u9FFF\uF900-\uFFEF]/.test(ch) ? 1 : /[A-Z\d_]/.test(ch) ? 0.72 : 0.6), 0).toFixed(2)
// 空白词位：[字数, 大小 0–1]
const BLANKS: [number, number][] = [[2, 1], [3, 0.8], [2, 0.6], [2, 0.6], [4, 0.4], [2, 0.4], [3, 0.3], [2, 0.2], [2, 0.2], [3, 0.1], [2, 0.1], [2, 0]]
// 词墙字号：按数量的平方根在最小与最大之间插值
function wallScale(n: number, items: { n: number }[]) {
  const v = items.map(x => Math.sqrt(x.n))
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  return hi > lo ? ((Math.sqrt(n) - lo) / (hi - lo)).toFixed(3) : '0.5'
}
// 面积图：按 squarified treemap 切分，画布宽高比固定，格子尽量接近正方形
const TREE_W = 100
const TREE_H = 112
const wallSize = computed(() => {
  const n = props.b.ty === 'avatars' ? props.b.items.length : 0
  return n <= 10 ? 'few' : n <= 36 ? 'mid' : ''
})
const treeCells = computed(() => {
  const b = props.b
  if (b.ty !== 'tree') return []
  const items = b.items.filter(x => x.n > 0)
  const total = items.reduce((a, x) => a + x.n, 0) || 1
  const k = (TREE_W * TREE_H) / total
  const worst = (row: number[], side: number) => {
    const sum = row.reduce((a, v) => a + v, 0)
    return Math.max(...row.map(v => Math.max((side * side * v) / (sum * sum), (sum * sum) / (side * side * v))))
  }
  const out: { k: string; n: number; c: string; fg: string; x: number; y: number; w: number; h: number }[] = []
  let x = 0
  let y = 0
  let w = TREE_W
  let h = TREE_H
  let i = 0
  while (i < items.length) {
    const side = Math.min(w, h)
    const row = [items[i]!.n * k]
    let j = i + 1
    while (j < items.length && worst([...row, items[j]!.n * k], side) <= worst(row, side)) row.push(items[j++]!.n * k)
    const thick = row.reduce((a, v) => a + v, 0) / side
    let at = 0
    row.forEach((v, r) => {
      const it = items[i + r]!
      const len = v / thick
      const [cx, cy, cw, ch] = w <= h ? [x + at, y, len, thick] : [x, y + at, thick, len]
      out.push({ ...it, x: cx, y: (cy / TREE_H) * 100, w: cw, h: (ch / TREE_H) * 100 })
      at += len
    })
    if (w <= h) { y += thick; h -= thick } else { x += thick; w -= thick }
    i = j
  }
  return out
})
const colSum = (col: { v: number }[]) => col.reduce((a, g) => a + g.v, 0)
const sMax = computed(() => (props.b.ty === 'vstack' ? Math.max(1, ...props.b.items.map(colSum)) : 1))
// 最大余数法取整，保证正好 100 格
const hundred = computed(() => {
  const b = props.b
  if (b.ty !== 'hundred') return []
  // 数据缺字段时按 0 算，避免 new Array(NaN) 让整页报错
  const val = b.items.map(x => (Number.isFinite(x.v) ? Math.max(0, x.v) : 0))
  const sum = val.reduce((a, v) => a + v, 0) || 1
  const raw = val.map(v => (v / sum) * 100)
  const n = raw.map(Math.floor)
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((x, y) => y[0] - x[0])
  let left = 100 - n.reduce((a, x) => a + x, 0)
  for (const [, i] of order) { if (left-- <= 0) break; n[i] = (n[i] ?? 0) + 1 }
  return b.items.flatMap((x, i) => new Array<string>(n[i] ?? 0).fill(x.c))
})

const mirrorUp = computed(() => (props.b.ty === 'mirror' ? Math.max(1, ...props.b.items.map(m => m.up)) : 1))
const mirrorDn = computed(() => (props.b.ty === 'mirror' ? Math.max(1, ...props.b.items.map(m => m.dn)) : 1))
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
.hero-v { margin: 6px 0 0; display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 8px; row-gap: 16px; }
.big { font-weight: 900; font-size: 96px; line-height: 1; letter-spacing: -.045em; font-variant-numeric: proportional-nums; }
/* 文字型主角：一行放得下就尽量大，--len 是估算的字宽 */
.big.txt { font-family: var(--a26-num); font-size: clamp(34px, calc((100cqw - 2 * var(--gut, 20px) - 4px) / var(--len)), 96px); line-height: 1.1; letter-spacing: -.02em; overflow-wrap: anywhere; }
a.big { color: inherit; text-decoration: none; }
a.big:hover { text-decoration: underline; text-decoration-thickness: .06em; text-underline-offset: .12em; }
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
.ln { --ht: 210px; }
.ln-dot { position: absolute; width: 11px; height: 11px; margin: -5.5px 0 0 -5.5px; border-radius: 50%; background: #0e0e0e; box-shadow: 0 0 0 2px #fff; }
.ln-plot { position: relative; height: var(--ht); padding-top: 34px; }
.ln-plot svg { display: block; width: 100%; height: calc(var(--ht) - 34px); overflow: visible; animation: a26-wipe linear both; animation-timeline: view(); animation-range: entry 0% entry 100%; }
.ln-area { fill: #5bbde6; }
.ln-line { fill: none; stroke: currentColor; stroke-width: 1.6; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.ln-tag { position: absolute; top: 0; font-size: 12px; font-weight: 900; white-space: nowrap; }
.ln-tag.mid { transform: translateX(-50%); }
.ln-tag.end { transform: translateX(-100%); }
.ln-tick { position: absolute; top: 18px; width: 2px; margin-left: -1px; background: currentColor; max-height: calc(var(--ht) - 18px); }
.axis-l { display: flex; justify-content: space-between; margin-top: 8px; font-size: 11px; font-weight: 700; opacity: .75; }

/* 上下对称柱 */
.mr { --sum: 240px; } /* 上下两半共用同一刻度 */
.mr-side { margin: 0; font-size: 12px; font-weight: 900; }
.mr-row { display: flex; gap: 8px; }
.mr-row.up { height: calc(18px + var(--sum) * var(--up) / (var(--up) + var(--dn))); align-items: flex-end; margin-top: 6px; }
.mr-row.dn { height: calc(18px + var(--sum) * var(--dn) / (var(--up) + var(--dn))); align-items: flex-start; margin-bottom: 6px; }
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

/* 分段竖条 */
.vs-legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 13px; font-weight: 700; }
.vs-legend li { display: flex; align-items: center; gap: 7px; }
.vs-legend i { width: 13px; height: 13px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px currentColor; }
.vs .vb-plot { margin-top: 40px; }
.vs-col { display: flex; flex-direction: column-reverse; overflow: hidden; }
.vs-col i { flex-basis: 0; min-height: 0; }

/* 100 格 */
.hd { display: grid; gap: 24px; }
.hd-grid { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 5px; }
.hd-grid i { aspect-ratio: 1; border-radius: 5px; }

/* 横条 */
.hb { display: grid; grid-template-columns: minmax(72px, max-content) minmax(0, 1fr) auto; align-items: center; column-gap: 10px; row-gap: 10px; }
.hb-k { font-size: 13px; font-weight: 700; white-space: nowrap; }
.hb-track { height: 26px; display: block; }
.hb-track .bar-x { display: block; height: 100%; min-width: 6px; border-radius: 6px; }
.hb-v { min-width: 48px; text-align: right; font-weight: 800; font-size: 14px; }

/* 两年对比 */
.pr { display: grid; gap: 13px; }
.pr-key { display: flex; gap: 18px; font-size: 12px; font-weight: 800; }
.pr-key span { display: flex; align-items: center; gap: 7px; }
.pr-key i { width: 20px; background: currentColor; }
.pr-key .a { height: 6px; border-radius: 3px; opacity: .25; }
.pr-key .b { height: 14px; border-radius: 4px; }
.pr-row { display: grid; grid-template-columns: 52px minmax(0, 1fr) 108px; align-items: center; column-gap: 10px; }
.pr-k { font-size: 14px; font-weight: 900; white-space: nowrap; }
.pr-bars { display: grid; gap: 3px; }
.pr-bars i { display: block; min-width: 3px; }
.pr-bars .a { height: 6px; border-radius: 3px; background: currentColor; opacity: .25; }
.pr-bars .b { height: 16px; border-radius: 4px; }
.pr-v { text-align: right; font-size: 14px; font-weight: 800; white-space: nowrap; }

/* 堆叠条 */
.st-bar { display: flex; height: 52px; border-radius: 12px; overflow: hidden; box-shadow: inset 0 0 0 2px currentColor; animation: a26-wipe linear both; animation-timeline: view(); animation-range: entry 0% entry 100%; }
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
.ls-t small { font-size: 12px; font-weight: 700; color: color-mix(in srgb, currentColor 72%, transparent); }
.ls-t small .pp, .vt-s .pp, .ga figcaption .pp, .fe-s .pp { margin-right: 6px; }
.hero-k .pp { margin-right: 8px; }
.hero-av { margin: 14px 0 2px; }
.hero-by { margin: 14px 0 0; display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 700; }
/* 小字里的链接（作品名）比普通小字醒目一档 */
.ls-t small a { color: inherit; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
.blk em { margin-left: .45em; font-family: var(--a26-sans); font-style: normal; font-size: .84em; font-weight: 700; opacity: .72; }
.fe-w { margin-top: 10px; }
.fe-w :deep(.pp) { flex-wrap: wrap; row-gap: 4px; }
.po-t em { display: block; margin: 6px 0 0; font-size: clamp(16px, .4em, 26px); }
.ls-v { font-weight: 900; font-size: 18px; white-space: nowrap; }

/* 纵向时间轴 */
.vt { list-style: none; margin: 0; padding: 0; }
.vt li { position: relative; display: grid; grid-template-columns: 50px 16px minmax(0, 1fr); column-gap: 13px; padding-bottom: 26px; }
.vt li:last-child { padding-bottom: 0; }
.vt li::before { content: ''; position: absolute; left: 69.5px; top: 12px; bottom: -12px; width: 3px; background: currentColor; }
.vt li:last-child::before { display: none; }
.vt-k { text-align: right; font-size: 17px; font-weight: 900; line-height: 24px; white-space: nowrap; }
.vt-dot { position: relative; width: 16px; height: 16px; margin-top: 4px; border-radius: 50%; box-shadow: 0 0 0 3px #0e0e0e; }
.vt-b { min-width: 0; }
.vt-t { margin: 0; display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-family: var(--a26-disp); font-size: 17px; font-weight: 900; line-height: 24px; }
.vt-t > :first-child { min-width: 0; overflow-wrap: anywhere; }
.vt a { color: inherit; text-decoration: none; }
.vt a:hover { text-decoration: underline; text-underline-offset: 3px; }
.vt-t b { flex: none; font-size: 19px; }
.vt-s { margin: 1px 0 0; font-size: 13px; font-weight: 700; color: color-mix(in srgb, currentColor 72%, transparent); }
.vt .vt-s a { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
.vt-x { margin: 9px 0 0; padding: 9px 13px; display: flex; align-items: baseline; gap: 10px; border-radius: 10px; background: color-mix(in srgb, currentColor 9%, transparent); font-size: 13px; font-weight: 700; }
.vt-x span { flex: none; opacity: .7; }
.vt-x a { flex: 1; min-width: 0; font-weight: 900; }
.vt-x b { font-weight: 900; }

/* 面积图 */
.tr { position: relative; aspect-ratio: 100 / 112; margin: -2px; }
.tr.fill { flex: 1; aspect-ratio: auto; margin: 0; }
.tr.fill > div { padding: 0; }
.tr.fill p { border-radius: 0; padding: 12px 14px; box-shadow: inset 0 0 0 1px rgba(14, 14, 14, .9); }
.tr.fill span { font-size: clamp(12px, min(15cqw, 18cqh), 40px); }
.tr.fill b { font-size: clamp(16px, min(36cqw, 38cqh), 110px); line-height: 1; }
.tr > div { container-type: size; position: absolute; box-sizing: border-box; padding: 2px; }
.tr p { margin: 0; height: 100%; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; padding: 7px 8px; border-radius: 8px; line-height: 1.15; }
.tr span { font-family: var(--a26-disp); font-size: clamp(11px, min(15cqw, 18cqh), 26px); font-weight: 900; }
.tr b { font-size: clamp(14px, min(32cqw, 32cqh), 56px); font-weight: 900; }

/* 气泡：面积对应篇数 */
.bb { list-style: none; margin: 0; padding: 0; container-type: inline-size; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px; }
.bb li { width: calc(29cqw * var(--d)); aspect-ratio: 1; box-sizing: border-box; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #5bbde6; color: #0e0e0e; }
.bb li.top { background: #0e0e0e; color: #fff; }
.bb span { font-family: var(--a26-disp); font-size: calc(4.6cqw * var(--d)); font-weight: 900; white-space: nowrap; }
.bb b { font-size: calc(6.4cqw * var(--d)); font-weight: 900; line-height: 1.15; }

/* 画廊 */
.ga { columns: 2; column-gap: 12px; }
.ga figure { margin: 0 0 18px; break-inside: avoid; }
.ga img { display: block; width: 100%; height: auto; border-radius: 6px; background: #fff; }
.ga figcaption { margin-top: 7px; font-size: 12px; font-weight: 700; line-height: 1.4; }
.ga figcaption a { display: block; color: inherit; text-decoration: none; font-family: var(--a26-disp); font-size: 13px; font-weight: 900; overflow-wrap: anywhere; }
.ga figcaption a:hover { text-decoration: underline; text-underline-offset: 3px; }
.ga figcaption > span { color: color-mix(in srgb, currentColor 72%, transparent); }

/* 特色作品 */
.fe { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.fe > a { display: flex; flex-direction: column; min-height: 168px; box-sizing: border-box; padding: 16px; border-radius: 18px; background: #fff; color: #0e0e0e; box-shadow: inset 0 0 0 2px #0e0e0e; text-decoration: none; }
.fe > a:first-child { background: var(--fbg); color: var(--ffg); }
.fe.n1 > a, .fe.n3 > a:first-child { grid-column: 1 / -1; }
.fe-k { font-size: 13px; font-weight: 700; }
.fe-v { margin: 2px 0 14px; font-size: 38px; font-weight: 900; line-height: 1.1; letter-spacing: -.02em; }
.fe-v small { margin-left: 4px; font-family: var(--a26-disp); font-size: 15px; letter-spacing: 0; }
.fe-t { margin-top: auto; font-family: var(--a26-disp); font-size: 16px; font-weight: 900; line-height: 1.35; overflow-wrap: anywhere; }
.fe > a:hover .fe-t { text-decoration: underline; text-underline-offset: 3px; }
/* 配图做底：压一层黑色渐变，文字用白色 */
.im { position: relative; isolation: isolate; overflow: hidden; background: #0e0e0e; color: #fff; }
.im::after { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(to top, rgba(14, 14, 14, .94) 8%, rgba(14, 14, 14, .62) 48%, rgba(14, 14, 14, .34)); }
.bgi { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; object-position: 50% 3%; }
.fe > a.im, .fe > a.im:first-child { background: #0e0e0e; color: #fff; min-height: 210px; }
.fe-s { margin-top: 2px; font-size: 12px; font-weight: 700; color: color-mix(in srgb, currentColor 72%, transparent); overflow-wrap: anywhere; }

/* 单篇海报 */
.po { display: flex; flex-direction: column; min-height: 230px; box-sizing: border-box; padding: 18px 20px; border-radius: 18px; text-decoration: none; container-type: inline-size; }
/* 照片墙：每行等高，宽度按比例分配，两端对齐 */
.ph { --h: 118px; display: flex; flex-wrap: wrap; gap: 6px; }
.ph a { position: relative; flex: var(--r) 1 calc(var(--r) * var(--h)); height: var(--h); overflow: hidden; border-radius: 6px; background: #2a2a2a; color: #fff; }
.ph img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform .4s; }
.ph a > span { position: absolute; inset: auto 0 0; padding: 22px 8px 6px; background: linear-gradient(to top, rgba(0, 0, 0, .78), transparent); font-family: var(--a26-disp); font-size: 11px; font-weight: 900; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ph small { display: flex; align-items: center; gap: 5px; margin-top: 3px; font-family: var(--a26-sans); font-size: .82em; font-weight: 700; }
.ph a:hover img { transform: scale(1.05); }
/* 头像墙 */
.aw { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-auto-flow: dense; gap: 7px; }
.aw.few { --a: 64px; grid-template-columns: repeat(auto-fill, var(--a)); gap: 10px; }
.aw.mid { --a: 52px; grid-template-columns: repeat(auto-fill, minmax(var(--a), 1fr)); }
.aw a { display: block; aspect-ratio: 1; }
.aw a.big { grid-column: span 2; grid-row: span 2; }
.aw img, .aw-more { display: block; width: 100%; height: 100%; box-sizing: border-box; border: 1.5px solid currentColor; border-radius: 50%; background: #fff; object-fit: cover; transition: transform .15s; }
.aw a.big img { border-width: 3px; }
.aw a:hover img { transform: scale(1.12); }
.aw-more { display: grid; place-items: center; aspect-ratio: 1; background: #0e0e0e; color: #fff; font-size: 13px; font-weight: 900; }
.aw-more.long { font-size: 11px; }
@media (min-width: 600px) { .aw:not(.few, .mid) { grid-template-columns: repeat(11, minmax(0, 1fr)); } }
.vt-img { display: block; width: min(100%, 360px); margin-top: 10px; box-sizing: border-box; border: 2px solid currentColor; border-radius: 10px; overflow: hidden; }
.vt-img img { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; object-position: 50% 22%; }
.po.im { min-height: 320px; }
.po.im .po-t { margin: auto 0 18px; }
.po.im .po-f { margin-top: 0; }
.po-k { font-size: 13px; font-weight: 700; }
.po-t { margin: 12px 0 24px; font-family: var(--a26-disp); font-size: clamp(27px, calc((100cqw - 4px) / var(--len)), 76px); font-weight: 900; line-height: 1.16; word-break: keep-all; overflow-wrap: anywhere; text-wrap: balance; }
.po:hover .po-t { text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 6px; }
.po-f { margin-top: auto; display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; font-size: 14px; font-weight: 700; }
.po-s { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.po-f b { font-size: 44px; font-weight: 900; line-height: 1; letter-spacing: -.03em; }

/* 并排排行 */
.du { display: grid; gap: 40px; }
.du-c { min-width: 0; }

/* 流行词卡片 */
.wc { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.wc figure { position: relative; margin: 0; min-height: 236px; padding: 12px 14px; box-sizing: border-box; display: flex; flex-direction: column; border-radius: 10px; color: #0e0e0e; }
.wc figure.im { color: #fff; }
.wc figure.im::after { background: linear-gradient(to top, rgba(14, 14, 14, .94), rgba(14, 14, 14, .55) 42%, rgba(14, 14, 14, 0) 72%); }
.wc .bgi { background: #fff; }
.wc-x { align-self: flex-end; padding: 3px 10px; border-radius: 99px; background: #0e0e0e; color: #fff; font-size: 15px; font-weight: 900; }
.wc figcaption { margin-top: auto; }
.wc p { margin: 0; }
.wc-k { font-family: var(--a26-disp); font-size: clamp(32px, 10vw, 44px); font-weight: 900; line-height: 1.1; }
.wc-n { font-size: 13px; font-weight: 700; }
.wc-s { padding-top: 7px; font-size: 11px; font-weight: 700; line-height: 1.4; }
.wc-s a { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; color: inherit; text-decoration: none; }
.wc-s a:hover { text-decoration: underline; }
.wc-s > span { display: flex; align-items: center; gap: 5px; }
.wc-s em { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-style: normal; }

/* 流行语 */
.ch { display: grid; gap: 22px; }
.ch figure { margin: 0; }
.ch-k { margin: 0 0 7px; display: flex; align-items: baseline; gap: 9px; font-family: var(--a26-disp); font-size: 26px; font-weight: 900; }
.ch-k b { font-size: 17px; }
.ch blockquote { position: relative; width: fit-content; max-width: 92%; box-sizing: border-box; margin: 0; padding: 12px 18px; border-radius: 18px 18px 18px 3px; background: #fff; color: #0e0e0e; font-size: 17px; font-weight: 700; line-height: 1.5; }
.ch figure:nth-child(even) { display: grid; justify-items: end; }
.ch figure:nth-child(even) blockquote { border-radius: 18px 18px 3px 18px; }
.ch mark { background: #f2c94c; color: inherit; }
.ch figcaption { margin-top: 7px; display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 12px; font-weight: 700; }
.ch figcaption a { color: inherit; text-decoration: none; }
.ch figcaption a:hover { text-decoration: underline; text-underline-offset: 3px; }
.ch figcaption > span { display: inline-flex; align-items: center; gap: 5px; }
.ra { list-style: none; margin: 0; padding: 0; }
.ra li { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 5px 0; border-bottom: 2px solid currentColor; }
.ra span { font-family: var(--a26-disp); font-size: calc(21px + var(--s) * 23px); font-weight: 900; line-height: 1.25; }
.ra b { font-size: 19px; font-weight: 900; }

/* 点阵 */
.dt { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--px), 1fr)); gap: 4px; animation: a26-drop linear both; animation-timeline: view(); animation-range: entry 0% entry 100%; }
.dt i { aspect-ratio: 1; border-radius: 50%; }

/* 月历 */
.cal { display: grid; gap: 3px; animation: a26-drop linear both; animation-timeline: view(); animation-range: entry 0% entry 100%; }
.cal-row { display: grid; grid-template-columns: 30px repeat(31, minmax(0, 1fr)); gap: 2px; align-items: center; }
.cal-m { font-size: 10px; font-weight: 800; opacity: .7; }
.cal i { aspect-ratio: 1; border-radius: 50%; }
.cal .on { background: currentColor; }
.cal .off { background: color-mix(in srgb, currentColor 11%, transparent); }
.cal .future { box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 18%, transparent); }
.cal .hi { box-shadow: 0 0 0 2px #fff, 0 0 0 3.5px currentColor; }

/* +1 方块 */
.wl { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 16px; row-gap: 2px; }
.wl li { display: inline-flex; align-items: baseline; gap: 4px; max-width: 100%; }
.wl-k { font-family: var(--a26-disp); font-weight: 900; line-height: 1.16; letter-spacing: -.01em; font-size: calc(20px + var(--s) * 40px); overflow-wrap: anywhere; }
.wl-n { font-size: 12px; font-weight: 700; opacity: .7; }

.bk { display: flex; flex-wrap: wrap; align-items: flex-end; column-gap: 16px; row-gap: 12px; }
.bk i { --fs: calc(20px + var(--s) * 40px); width: calc(var(--w) * var(--fs)); height: var(--fs); max-width: 100%; border: 3px dashed currentColor; border-radius: 10px; opacity: .55; }

.kr { margin: 0; display: grid; gap: 10px; }
.kr > div { display: grid; grid-template-columns: 76px 1fr; gap: 14px; align-items: baseline; }
.kr dt { background: #0E0E0E; border-radius: 8px; padding: 5px 0; text-align: center; font-size: 13px; font-weight: 700; line-height: 1.3; }
.kr dd { margin: 0; display: flex; flex-wrap: wrap; column-gap: 14px; row-gap: 2px; font-family: var(--a26-disp); font-size: 19px; font-weight: 900; line-height: 1.4; }

.tk { display: flex; flex-wrap: wrap; gap: 10px; }
.tk-i { width: 72px; height: 72px; border-radius: 18px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.tk-i span { font-weight: 900; font-size: 26px; }
.tk-i small { font-size: 11px; font-weight: 700; }

/* 条形生长 */
.bar-x { transform-origin: left center; animation: a26-gx linear both; animation-timeline: view(); animation-range: entry 0% entry 100%; }
.bar-y.up { transform-origin: bottom center; animation: a26-gy linear both; animation-timeline: view(); animation-range: entry 0% entry 100%; }
.bar-y.dn { transform-origin: top center; animation: a26-gy linear both; animation-timeline: view(); animation-range: entry 0% entry 100%; }
@keyframes a26-gx { from { transform: scaleX(0); } }
@keyframes a26-gy { from { transform: scaleY(0); } }
@keyframes a26-wipe { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes a26-drop { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }

@media (min-width: 960px) {
  .hero-k { font-size: 20px; }
  .big { font-size: clamp(96px, 8.6vw, 150px); }
  .unit { font-size: 30px; }
  .hero-sub { font-size: 18px; }
  .big.txt { font-size: clamp(44px, calc((100cqw - 4px) / var(--len)), 132px); }
  .h-t { font-size: 22px; }
  .h-n { font-size: 14px; }
  .gd { grid-template-columns: repeat(var(--wcols), minmax(0, 1fr)); }
  .gd-v { font-size: 34px; }
  .gd.l .gd-v { font-size: 46px; }
  .gd.s .gd-v { font-size: 28px; }
  .gd-k { font-size: 15px; }
  .gd-d, .ls-t small { font-size: 13px; }
  .pn-k { font-size: 15px; }
  .pn-note { font-size: 15px; }
  .axis-l, .vb-labels { font-size: 12.5px; }
  .ln-tag, .vb-tag { font-size: 13.5px; }
  .st-legend li { font-size: 16px; }
  .st-legend b { font-size: 20px; }
  .vt-t { font-size: 19px; }
  .vt-t b { font-size: 21px; }
  .wc { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
  .wc figure { min-height: 330px; padding: 16px 20px 18px; }
  .wc figure:nth-child(-n+2) { grid-column: span 2; min-height: 420px; }
  .wc-k { font-size: 46px; }
  .wc figure:nth-child(-n+2) .wc-k { font-size: 84px; }
  .wc-n { font-size: 16px; }
  .wc-s { font-size: 13px; }
  .wc-x { font-size: 20px; padding: 4px 14px; }
  .ch blockquote { font-size: 20px; }
  .ch figcaption { font-size: 13px; }
  .ch-k { font-size: 32px; }
  .ra span { font-size: calc(26px + var(--s) * 34px); }
  .ra b { font-size: 26px; }
  .ga { columns: var(--cols); }
  .ph { --h: 200px; gap: 8px; }
  .ph a > span { padding: 34px 12px 9px; font-size: 14px; }
  .po.im { min-height: 360px; }
  .pr-row { grid-template-columns: 64px minmax(0, 1fr) 124px; }
  .pr-k, .pr-v { font-size: 15px; }
  .hd { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 40px; align-items: center; }
  .hd-grid { gap: 6px; }
  .du { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 44px 32px; }
  .du .ls-t > a, .du .ls-t > span { font-size: 15px; }
  .du .ls li { gap: 9px; }
  .du .ls-n { width: 16px; font-size: 16px; }
  .du .ls-v { font-size: 16px; }
  .pn { padding: 22px 26px 26px; }
  .pn-big { font-size: 52px; }
  .ln { --ht: 330px; }
  .mr { --sum: 310px; }
  .mr-n, .mr-axis span { font-size: 12.5px; }
  .hb-k { font-size: 14px; }
  .ls-t > a, .ls-t > span { font-size: 17px; }
  .wl { column-gap: 22px; row-gap: 4px; }
  .wl-k { font-size: calc(26px + var(--s) * 58px); }
  .wl-n { font-size: 14px; }
  .bk { column-gap: 22px; row-gap: 16px; }
  .bk i { --fs: calc(26px + var(--s) * 58px); }
  .kr { gap: 12px; }
  .kr > div { grid-template-columns: 96px 1fr; gap: 20px; }
  .kr dt { font-size: 15px; }
  .kr dd { font-size: 24px; column-gap: 20px; }
  .cal-row { gap: 4px; grid-template-columns: 36px repeat(31, minmax(0, 1fr)); }
  .cal { gap: 5px; }
  .cal-m { font-size: 11px; }
  .tk-i { width: 88px; height: 88px; border-radius: 20px; }
}

@media (prefers-reduced-motion: reduce) {
  .blk, .bar-x, .bar-y.up, .bar-y.dn, .st-bar, .ln-plot svg, .dt, .cal { animation: none; }
}
</style>

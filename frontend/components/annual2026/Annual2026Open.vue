<template>
  <!-- 开场图：一章最前面的通栏大图，文字尽量少 -->
  <div class="op" :class="`o-${o.ty}`" :style="{ background: o.bg, color: o.fg }">
    <div v-if="o.head" class="op-h">
      <p v-if="o.head.k" class="op-k">{{ o.head.k }}</p>
      <p class="op-v"><span :class="o.head.txt ? 'txt' : 'num'" :style="{ '--len': glyphs(o.head.v) }">{{ o.head.v }}</span><small v-if="o.head.u">{{ o.head.u }}</small></p>
      <p v-if="o.head.by" class="op-by"><Annual2026People :people="o.head.by" :size="44" />{{ o.head.by.map(p => p.name).join('、') }}</p>
      <p v-if="o.head.s" class="op-s">{{ o.head.s }}</p>
    </div>

    <!-- 色块拼图 -->
    <div v-if="o.ty === 'bento'" class="bt" :style="{ '--rows': o.rows }">
      <div v-for="t in o.tiles" :key="t.k" class="bt-t" :style="{ background: t.bg, color: t.fg, '--w': t.w, '--h': t.h || 1, '--mw': t.mw || 1 }">
        <div class="bt-in">
          <p class="bt-k"><Annual2026People v-if="t.av" :people="[t.av]" :size="34" />{{ t.k }}<b v-if="t.chip" class="num">{{ t.chip }}</b></p>
          <p class="bt-v num" :style="{ '--len': bentoLen(t.v, t.u) }">{{ t.v }}<small v-if="t.u">{{ t.u }}</small></p>
          <p v-if="t.s" class="bt-s">{{ t.s }}</p>
        </div>
        <div v-if="t.parts" class="bt-p">
          <div v-for="p in t.parts" :key="p.k" :style="{ flexGrow: p.n, background: p.bg, color: p.fg }"><span>{{ p.k }}</span><b class="num">{{ p.v }}</b><small v-if="p.d" class="num">{{ p.d }}</small></div>
        </div>
      </div>
    </div>

    <Annual2026Slots v-else-if="o.ty === 'slots'" :o="o" />
    <Annual2026Kwic v-else-if="o.ty === 'kwic'" :kwic="o.kwic" />
    <Annual2026Net v-else-if="o.ty === 'net'" :net="o.net" />

    <!-- 一句一条的色带 -->
    <template v-else-if="o.ty === 'bands'">
      <figure v-for="q in o.items" :key="q.to" class="bd" :style="{ background: q.bg, color: q.fg }">
        <blockquote><NuxtLink :to="q.to" target="_blank">{{ q.q }}</NuxtLink></blockquote>
        <figcaption><NuxtLink :to="q.to" target="_blank">{{ q.t }}</NuxtLink><span><Annual2026People :people="q.by" />{{ q.s }}</span></figcaption>
      </figure>
    </template>

    <div v-else-if="o.ty === 'tree'" class="ot">
      <Annual2026Block :b="{ ty: 'tree', items: o.items, fill: true }" />
    </div>

    <!-- 书架：一本是一篇，按发布时间从左到右排 -->
    <div v-else-if="o.ty === 'books'" class="bk">
      <ul class="op-lg"><li v-for="l in o.legend" :key="l.k"><i :style="{ background: l.c }" />{{ l.k }}</li></ul>
      <div class="bk-s">
        <template v-for="(b, i) in o.books" :key="b.to">
          <span v-if="i === 0 || o.books[i - 1]!.m !== b.m" class="bk-m"><b class="num">{{ b.m }}</b>月</span>
          <NuxtLink :to="b.to" target="_blank" :title="b.t" :aria-label="b.t"><i :style="{ height: `${b.h * 100}%`, background: b.c }" /></NuxtLink>
        </template>
      </div>
    </div>

    <!-- 高度对应分数的立柱，书名竖排 -->
    <div v-else-if="o.ty === 'towers'" class="tw">
      <p class="op-n">{{ o.k }}</p>
      <ol>
        <li v-for="t in o.items" :key="t.to" :style="{ '--v': (t.n / (o.items[0]?.n || 1)).toFixed(3) }">
          <b class="num">{{ t.v }}</b>
          <NuxtLink :to="t.to" target="_blank" :style="{ background: t.c }"><span>{{ t.t }}</span></NuxtLink>
          <small><Annual2026People :people="t.by" :size="22" /><span>{{ t.s }}</span></small>
        </li>
      </ol>
    </div>

    <!-- 书堆：每三本是一套《三体》 -->
    <div v-else-if="o.ty === 'piles'" class="pl" :class="piles.length < 6 && 'few'" :style="{ '--n': piles.length, '--per': piles[0]?.length || 1 }" aria-hidden="true">
      <div v-for="(p, i) in piles" :key="i"><i v-for="(b, j) in p" :key="j" :class="`v${b.v}`" :style="{ marginLeft: `${b.x}%`, width: `${b.w}%` }">{{ VOL[b.v] }}</i></div>
    </div>

    <!-- 竞赛：每场一段，两端是开始和截止日期 -->
    <ol v-else-if="o.ty === 'contests'" class="ct">
      <li v-for="c in o.items" :key="c.name" :style="{ '--c': c.c }">
        <div class="ct-a num"><b>{{ c.from }}</b><i /><b>{{ c.till }}</b></div>
        <div class="ct-b" :class="{ im: c.img }">
          <component :is="c.to ? NuxtLink : 'div'" :to="c.to" :target="c.to ? '_blank' : undefined" class="ct-p" tabindex="-1" aria-hidden="true">
            <img v-if="c.img" :src="c.img" :style="{ objectPosition: c.pos }" alt="" loading="lazy" decoding="async"><span v-else>{{ c.name.match(/“(.+?)”/)?.[1] || c.name.slice(-4) }}</span>
          </component>
          <div class="ct-t">
            <p class="ct-n"><NuxtLink v-if="c.to" :to="c.to" target="_blank">{{ c.name }}</NuxtLink><template v-else>{{ c.name }}</template></p>
            <p class="ct-v"><b class="num">{{ c.n }}</b>篇<span>{{ c.s }}</span></p>
            <div v-if="c.top" class="ct-top"><b class="num">{{ c.top.v }}</b><p><NuxtLink :to="c.top.to" target="_blank">{{ c.top.t }}<em v-if="c.top.t2">{{ c.top.t2 }}</em></NuxtLink><small><Annual2026People :people="c.top.by" />{{ c.top.s }}</small></p></div>
          </div>
        </div>
      </li>
    </ol>

    <!-- 大照片 + 一个词 -->
    <template v-else-if="o.ty === 'photo'">
      <img class="ptg" :src="o.src" alt="" decoding="async">
      <div class="pt">
        <p class="pt-w">{{ o.word }}</p>
        <p class="pt-x num">{{ o.chip }}</p>
        <p class="pt-c"><NuxtLink :to="o.credit.to" target="_blank">{{ o.credit.t }}</NuxtLink><span><Annual2026People :people="o.credit.by" />{{ o.credit.s }}</span></p>
      </div>
      <div class="pt-s">
        <NuxtLink v-for="p in o.strip" :key="p.src" :to="p.to" target="_blank"><img :src="p.src" alt="" loading="lazy" decoding="async"><span>{{ p.t }}<small><Annual2026People :people="p.by" />{{ p.s }}</small></span></NuxtLink>
      </div>
    </template>

    <!-- 桑葚图：从哪来、到哪去 -->
    <template v-else-if="o.ty === 'sankey'">
      <p v-if="o.heads" class="sk-h" :class="`n${o.heads.length}`"><span v-for="h in o.heads" :key="h">{{ h }}</span></p>
      <Annual2026Sankey :flow="o.flow" :names="o.names" :colors="o.colors" :unit="o.unit" :fmt="n => short(n, o.ty === 'sankey' ? o.unit : '')" />
      <div v-if="o.facts?.length" class="sl-f"><p v-for="f in o.facts" :key="f.k"><b class="num">{{ f.v }}</b>{{ f.u }}<span>{{ f.k }}</span></p></div>
    </template>

    <Annual2026Coauthors v-else-if="o.ty === 'coauthors'" :net="o.net" />
    <Annual2026Skyline v-else-if="o.ty === 'skyline'" :hours="o.hours" />
    <div v-else-if="o.ty === 'wheel'" class="wh"><Annual2026Chart :b="{ ty: 'pie', out: true, items: o.items }" /></div>

    <!-- 24 小时钟面：0 点朝上，越长发帖越多 -->
    <div v-else-if="o.ty === 'clock'" class="ck">
      <svg viewBox="-112 -112 224 224" role="img" :aria-label="o.tag">
        <path v-for="(c, i) in clock" :key="i" :d="c.d" :class="{ hi: c.hi }" />
        <text v-for="h in [0, 3, 6, 9, 12, 15, 18, 21]" :key="h" :x="25 * Math.sin((h / 12) * Math.PI)" :y="-25 * Math.cos((h / 12) * Math.PI)">{{ h }}</text>
      </svg>
      <p class="op-n">{{ o.tag }}</p>
    </div>

    <div v-else-if="o.ty === 'blocks'" class="op-b">
      <Annual2026Block v-for="(b, i) in o.blocks" :key="i" :b="b" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NuxtLink } from '#components'
import type { A26Open } from '~/composables/useAnnual2026'
import { fmtInt, fmtWan } from '~/composables/useAnnual2026'

const props = defineProps<{ o: A26Open }>()

/** 估算字宽（以字号为 1）：汉字 1，数字 0.64，标点 0.3 */
const glyphs = (t: string) => Array.from(t).reduce((a, ch) => a + (/[\u2E80-\u9FFF]/.test(ch) ? 1 : /[,.]/.test(ch) ? 0.3 : 0.64), 0).toFixed(2)

/** 单位的字号是数字的 0.34 倍，另有 0.12 的间距 */
const bentoLen = (v: string, u = '') => (Number(glyphs(v)) + (u ? Array.from(u).length * 0.34 + 0.12 : 0)).toFixed(2)

/** 桑葚图上的数量：票数用“9.2万”，人数用整数 */
const short = (n: number, unit: string) => (unit === '票' && n >= 10000 ? fmtWan(n) : fmtInt(n))

const VOL = ['三体', '黑暗森林', '死神永生']
// 每摞的册数一样；左右错位用固定的序列，保证服务端和浏览器一致
const piles = computed(() => {
  if (props.o.ty !== 'piles') return []
  const n = props.o.books
  const cols = n <= 7 ? 1 : n <= 20 ? 2 : n <= 42 && !props.o.wall ? 3 : 6
  const per = Math.ceil(n / cols)
  const all = Array.from({ length: n }, (_, i) => ({ v: i % 3, x: (i * 7) % 11, w: 82 + ((i * 5) % 8) }))
  return Array.from({ length: cols }, (_, c) => all.slice(c * per, (c + 1) * per))
})

const clock = computed(() => {
  if (props.o.ty !== 'clock') return []
  const h = props.o.hours
  const max = Math.max(1, ...h)
  const r0 = 34
  return h.map((v, i) => {
    const r = r0 + 74 * (v / max)
    const a = ((i - 0.44) / 12) * Math.PI
    const b = ((i + 0.44) / 12) * Math.PI
    const at = (q: number, t: number) => `${(q * Math.sin(t)).toFixed(2)} ${(-q * Math.cos(t)).toFixed(2)}`
    return { hi: v === max, d: `M${at(r0, a)}L${at(r, a)}A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${at(r, b)}L${at(r0, b)}A${r0} ${r0} 0 0 0 ${at(r0, a)}Z` }
  })
})
</script>

<style scoped>
.op { position: relative; box-sizing: border-box; min-height: 100svh; padding: 46px 0 0; display: flex; flex-direction: column; --mx: 20px; }
.num { font-family: var(--a26-num); }
.op-h { padding: 26px var(--mx) 0; }
.op-k { margin: 0; font-size: 16px; font-weight: 700; }
.op-v { margin: 2px 0 0; display: flex; align-items: baseline; gap: 8px; font-weight: 900; line-height: 1.05; }
.op-v .num { font-size: 76px; letter-spacing: -.045em; }
.op-v .txt { font-family: var(--a26-disp); font-size: clamp(44px, calc((100vw - 48px) / var(--len)), 96px); line-height: 1.1; text-wrap: balance; }
.op-v small { font-family: var(--a26-disp); font-size: 24px; }
.op-s { margin: 6px 0 0; font-size: 16px; font-weight: 700; line-height: 1.6; }
.op-by { margin: 14px 0 0; display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 700; }
.op-n { margin: 0; font-size: 13px; font-weight: 700; }
.op a { color: inherit; text-decoration: none; }
.op a:hover { text-decoration: underline; text-underline-offset: 4px; }
.op-lg { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; font-weight: 700; }
.op-lg li { display: flex; align-items: center; gap: 7px; }
.op-lg i { width: 13px; height: 13px; border-radius: 3px; }
.op-b { flex: 1; padding: 26px 0 72px; }

/* 色块拼图 */
.bt { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(136px, 1fr); grid-auto-flow: dense; }
.bt-t { grid-column: span var(--mw); display: flex; flex-direction: column; min-width: 0; }
.bt-t:first-child { grid-row: span 3; }
.bt-in { flex: 1; container-type: size; display: flex; flex-direction: column; justify-content: center; padding: 14px 18px; box-sizing: border-box; min-height: 0; }
.bt-k { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 700; }
.bt-k b { margin-left: auto; padding: 2px 9px; border-radius: 99px; background: #0e0e0e; color: #fff; font-size: 12px; font-weight: 800; }
.bt-v { margin: 0; font-weight: 900; font-size: min(calc(86cqw / var(--len)), 58cqh); line-height: 1.06; letter-spacing: -.045em; white-space: nowrap; }
.bt-v small { margin-left: .12em; font-family: var(--a26-disp); font-size: .34em; letter-spacing: 0; }
.bt-s { margin: 0; font-size: 13px; font-weight: 700; }
.bt-p { display: flex; height: 30%; min-height: 104px; }
.bt-p > div { flex-basis: 0; min-width: 0; padding: 12px 16px; display: flex; flex-direction: column; justify-content: flex-end; line-height: 1.1; }
.bt-p span { font-size: 14px; font-weight: 700; }
.bt-p b { font-size: clamp(28px, 4vw, 60px); font-weight: 900; letter-spacing: -.03em; }
.bt-p small { font-size: 13px; font-weight: 800; }

/* 色带 */
.o-bands .op-h { padding-bottom: 18px; }
.bd { flex: 1; min-height: 88px; margin: 0; padding: 14px var(--mx); display: flex; flex-direction: column; justify-content: center; gap: 6px; }
.bd blockquote { margin: 0; font-family: var(--a26-disp); font-size: clamp(23px, 6.3vw, 30px); font-weight: 900; line-height: 1.25; text-wrap: balance; }
.bd figcaption { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; font-size: 13px; font-weight: 700; }
.bd figcaption > span { display: inline-flex; align-items: center; gap: 6px; }
.bd:nth-of-type(even) { align-items: flex-end; text-align: right; }

/* GoI 面积图 */
.ot { flex: 1; display: flex; flex-direction: column; margin-top: 18px; min-height: 480px; }
.ot :deep(.t-tree) { flex: 1; padding: 0; display: flex; animation: none; }

/* 书架 */
.bk { --rh: 84px; --bw: 5px; --gap: 1.4px; padding: 20px var(--mx) 64px; }
.bk-s { margin-top: 24px; display: flex; flex-wrap: wrap; align-items: flex-end; }
.bk-s a { box-sizing: border-box; width: calc(var(--bw) + var(--gap)); height: calc(var(--rh) + 8px); margin-bottom: 14px; display: flex; align-items: flex-end; border-bottom: 8px solid #7A4A2B; }
.bk-s i { display: block; width: var(--bw); border-radius: 1px 1px 0 0; transition: transform .15s; }
.bk-s a:hover i { transform: translateY(-7px); }
.bk-m { height: calc(var(--rh) + 8px); margin-bottom: 14px; box-sizing: border-box; width: 20px; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; padding-bottom: 5px; border-bottom: 8px solid #7A4A2B; font-size: 10px; font-weight: 900; line-height: 1.15; }
.bk-m b { font-size: 15px; font-weight: 900; letter-spacing: -.06em; }

/* 立柱 */
.tw { flex: 1; display: flex; flex-direction: column; padding: 26px var(--mx) 0; }
.tw ol { flex: 1; list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; min-height: 480px; align-items: end; }
.tw li { height: calc(100% * var(--v)); display: flex; flex-direction: column; min-width: 0; }
.tw b { font-size: clamp(20px, 5.4vw, 26px); font-weight: 900; letter-spacing: -.04em; text-align: center; }
.tw li > a { flex: 1; min-height: 0; display: flex; justify-content: center; align-items: flex-start; padding: 14px 4px; color: #0e0e0e; overflow: hidden; }
.tw li > a span { writing-mode: vertical-rl; font-family: var(--a26-disp); font-size: clamp(17px, 5vw, 21px); font-weight: 900; line-height: 1.15; max-height: 100%; }
.tw small { order: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; height: 62px; font-size: 11px; font-weight: 700; text-align: center; line-height: 1.2; }
.tw small span:last-child { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 书堆 */
.pl { flex: 1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 10px; align-items: end; padding: 28px var(--mx) 0; }
.pl > div { display: flex; flex-direction: column-reverse; }
.pl i { box-sizing: border-box; height: 24px; padding: 0 9px; display: flex; align-items: center; border-radius: 3px; box-shadow: inset 0 0 0 1.5px #0e0e0e; font-family: var(--a26-disp); font-size: 11px; font-style: normal; font-weight: 900; white-space: nowrap; overflow: hidden; }
.pl.few { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
.pl.few i { --bh: clamp(26px, calc((100svh - 360px) / var(--per)), calc(130px - 20px * var(--n))); height: var(--bh); padding: 0 .8em; font-size: calc(var(--bh) * .42); }
.pl .v0 { background: #0e0e0e; color: #fff; }
.pl .v1 { background: #f2c94c; color: #0e0e0e; }
.pl .v2 { background: #fff; color: #0e0e0e; }

/* 竞赛 */
.ct { list-style: none; margin: 0; padding: 26px var(--mx) 72px; display: grid; gap: 34px; }
.ct li { display: grid; grid-template-columns: 46px minmax(0, 1fr); gap: 14px; }
.ct-a { display: flex; flex-direction: column; align-items: center; font-size: 15px; }
.ct-a b { font-weight: 900; }
.ct-a i { flex: 1; width: 12px; margin: 7px 0; border-radius: 6px; background: var(--c); }
.ct-b { display: flex; flex-direction: column; background: #fff; color: #0e0e0e; overflow: hidden; border-radius: 6px; }
.ct-p { display: grid; place-items: center; background: var(--c); color: #0e0e0e; min-height: 116px; }
.op a.ct-p:hover { text-decoration: none; }
.ct-p img { display: block; width: 100%; height: 100%; max-height: 190px; object-fit: cover; object-position: 50% 12%; }
.ct-p span { font-family: var(--a26-disp); font-size: 44px; font-weight: 900; letter-spacing: .02em; }
.ct-t { padding: 14px 16px 16px; }
.ct-n { margin: 0; font-family: var(--a26-disp); font-size: 20px; font-weight: 900; line-height: 1.25; }
.ct-v { margin: 4px 0 0; font-family: var(--a26-disp); font-size: 15px; font-weight: 900; }
.ct-v b { margin-right: 4px; font-size: 46px; line-height: 1; letter-spacing: -.04em; }
.ct-v span { margin-left: 14px; font-family: var(--a26-sans); font-size: 13px; font-weight: 700; }
.ct-top { margin-top: 12px; padding-top: 11px; border-top: 2px solid; display: flex; align-items: center; gap: 12px; }
.ct-top > b { font-size: 24px; font-weight: 900; letter-spacing: -.03em; }
.ct-top p { margin: 0; min-width: 0; font-family: var(--a26-disp); font-size: 15px; font-weight: 900; line-height: 1.3; }
.ct-top em { margin-left: 6px; font-style: normal; font-size: .86em; opacity: .7; }
.ct-top small { display: flex; align-items: center; gap: 6px; margin-top: 2px; font-family: var(--a26-sans); font-size: 12px; font-weight: 700; color: #555; }

/* 大照片 */
.o-photo { justify-content: flex-end; isolation: isolate; }
.ptg { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; }
.o-photo::after { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(to top, rgba(14, 14, 14, .92), rgba(14, 14, 14, .12) 62%, rgba(14, 14, 14, .5)); }
.pt { padding: 60px var(--mx) 22px; }
.pt-w { margin: 0; font-family: var(--a26-disp); font-size: min(44vw, 210px); font-weight: 900; line-height: 1; letter-spacing: -.03em; }
.pt-x { margin: 10px 0 0; font-size: 19px; font-weight: 900; text-wrap: balance; }
.pt-c { margin: 10px 0 0; display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 13px; font-weight: 700; }
.pt-c > span { display: inline-flex; align-items: center; gap: 6px; }
.pt-s { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pt-s a { position: relative; display: block; height: 170px; overflow: hidden; }
.pt-s img { display: block; width: 100%; height: 100%; object-fit: cover; }
.pt-s a > span { position: absolute; inset: auto 0 0; padding: 34px 9px 8px; background: linear-gradient(to top, rgba(0, 0, 0, .85), transparent); font-family: var(--a26-disp); font-size: 12px; font-weight: 900; line-height: 1.3; }
.pt-s small { display: flex; align-items: center; gap: 5px; margin-top: 3px; font-family: var(--a26-sans); font-size: 11px; font-weight: 700; white-space: nowrap; overflow: hidden; }

/* 桑葚图：每列上方写这一列是什么 */
.sk-h { margin: 22px 15px 0; display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; }
.sl-f { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; padding: 18px var(--mx) 26px; }
.sl-f p { margin: 0; font-family: var(--a26-disp); font-size: 15px; font-weight: 900; }
.sl-f b { margin-right: 4px; font-size: 32px; letter-spacing: -.03em; }
.sl-f span { display: block; font-family: var(--a26-sans); font-size: 13px; font-weight: 700; }

/* 颜色圆盘 */
.wh { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 14px 8px 56px; }

/* 天际线：上面是夜空，地平线附近按一天的时间变色 */
.o-skyline { background: linear-gradient(to bottom, #0b1030 44%, rgba(11, 16, 48, .62) 74%, rgba(11, 16, 48, .06) 100%), linear-gradient(90deg, #0b1030 6%, #232c5c 17%, #b9785f 27%, #8fbdd8 41%, #b9dcec 51%, #8fbdd8 62%, #cf7557 76%, #4a3566 86%, #0b1030 97%) !important; }

/* 钟面 */
.ck { flex: 1; display: grid; place-content: center; justify-items: center; gap: 14px; padding: 18px var(--mx) 56px; }
.ck svg { width: min(100vw - 24px, 560px); height: auto; }
.ck path { fill: #5bbde6; }
.ck path.hi { fill: #f2c94c; }
.ck text { fill: currentColor; font: 800 7px var(--a26-num); text-anchor: middle; dominant-baseline: central; }
.ck .op-n { font-size: 16px; font-weight: 900; }

@media (min-width: 960px) {
  .op { padding-top: 52px; --mx: max(56px, calc((100vw - 1280px) / 2 + 56px)); }
  .op-h { padding-top: 38px; }
  .op-k { font-size: 20px; }
  .op-v .num { font-size: clamp(96px, 8.6vw, 148px); }
  .op-v .txt { font-size: clamp(64px, 7vw, 120px); }
  .op-v small { font-size: 30px; }
  .op-s { font-size: 20px; }
  .op-n, .op-lg { font-size: 15px; }
  .op-b { padding: 40px var(--mx) 96px; --gut: 0px; }

  .bt { grid-template-columns: repeat(12, minmax(0, 1fr)); grid-template-rows: repeat(var(--rows), minmax(0, 1fr)); grid-auto-rows: auto; }
  .bt-t, .bt-t:first-child { grid-column: span var(--w); grid-row: span var(--h); }
  .bt-in { padding: 22px 32px; min-height: 150px; }
  .bt-k { font-size: 18px; }
  .bt-k b { font-size: 15px; padding: 3px 12px; }
  .bt-s { font-size: 16px; }
  .bt-p { height: 34%; }
  .bt-p > div { padding: 22px 32px; }
  .bt-p span { font-size: 18px; }
  .bt-p small { font-size: 16px; }

  .bd { flex-direction: row; align-items: center; justify-content: space-between; gap: 40px; min-height: 100px; }
  .bd:nth-of-type(even) { flex-direction: row-reverse; align-items: center; }
  .bd blockquote { font-size: clamp(38px, 4vw, 62px); text-wrap: nowrap; }
  .bd figcaption { flex: none; flex-direction: column; align-items: flex-start; font-size: 15px; }
  .bd:nth-of-type(even) figcaption { align-items: flex-end; }

  .o-tree { flex-direction: row; }
  .o-tree .op-h { flex: 0 0 34%; box-sizing: border-box; padding: 38px 24px 0 var(--mx); }
  .ot { margin: 0; position: relative; }

  .bk { --rh: clamp(100px, calc((100svh - 470px) / 4), 170px); --bw: 7.6px; --gap: 1.6px; padding: 26px var(--mx) 72px; }
  .bk-s a, .bk-m { border-bottom-width: 12px; height: calc(var(--rh) + 12px); margin-bottom: 26px; }
  .bk-m { width: 34px; font-size: 14px; padding-bottom: 8px; }
  .bk-m b { font-size: 25px; }

  .o-towers { flex-direction: row; }
  .o-towers .op-h { flex: 0 0 42%; box-sizing: border-box; padding: 38px 32px 0 var(--mx); }
  .tw { padding: 42px var(--mx) 0 24px; }
  .tw .op-n { font-size: 20px; }
  .tw ol { gap: 10px; }
  .tw b { font-size: 34px; }
  .tw li > a { padding: 20px 8px; }
  .tw li > a span { font-size: clamp(24px, 2.3vw, 36px); }
  .tw small { font-size: 13px; height: 74px; }

  .pl { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0 22px; }
  .pl i { height: max(34px, calc((100svh - 372px) / 11)); font-size: 19px; padding: 0 16px; border-radius: 4px; }

  .ct { padding: 34px var(--mx) 104px; gap: 40px; }
  .ct li { grid-template-columns: 96px minmax(0, 1fr); gap: 28px; }
  .ct-a { font-size: 28px; }
  .ct-a i { width: 18px; margin: 10px 0; border-radius: 9px; }
  .ct-b { flex-direction: row; min-height: 268px; border-radius: 10px; }
  .ct li:nth-child(even) .ct-b { flex-direction: row-reverse; }
  .ct-p { flex: 0 0 57%; position: relative; }
  .ct-p img { position: absolute; inset: 0; max-height: none; }
  .ct-p span { font-size: 92px; }
  .ct-t { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; padding: 26px 34px; }
  .ct-n { font-size: 28px; }
  .ct-v { font-size: 20px; margin-top: 8px; }
  .ct-v b { font-size: 84px; }
  .ct-v span { font-size: 16px; }
  .ct-top { margin-top: 16px; padding-top: 16px; }
  .ct-top > b { font-size: 34px; }
  .ct-top p { font-size: 19px; }
  .ct-top small { font-size: 14px; }

  .pt { padding-bottom: 34px; }
  .pt-w { font-size: clamp(220px, 23vw, 380px); }
  .pt-x { font-size: 28px; }
  .pt-c { font-size: 15px; }
  .pt-s a { height: 24vh; min-height: 200px; }
  .pt-s a > span { padding: 50px 20px 16px; font-size: 17px; }
  .pt-s small { font-size: 13px; }

  .sk-h { margin: 26px calc(var(--mx) + 176px) 0; font-size: 17px; }
  .sl-f { grid-template-columns: repeat(2, max-content); gap: 72px; padding: 26px var(--mx) 34px; }
  .sl-f p { font-size: 22px; }
  .sl-f b { font-size: 58px; }
  .sl-f span { font-size: 16px; }

  .o-blocks :deep(.ln) { --ht: calc(100svh - 372px); }

  /* 标题浮在左上角，图占满一屏 */
  .o-net .op-h { position: absolute; }

  .o-clock, .o-wheel, .o-coauthors { flex-direction: row; align-items: center; }
  .o-clock .op-h, .o-wheel .op-h { flex: 0 0 40%; box-sizing: border-box; padding: 0 0 0 var(--mx); }
  .o-coauthors .op-h { flex: 0 0 33%; box-sizing: border-box; padding: 0 0 0 var(--mx); }
  .wh { padding: 20px 48px 40px 0; }
  .wh :deep(svg) { max-height: calc(100svh - 110px); }
  .ck { padding: 20px 40px 40px; }
  .ck svg { width: min(52vw, 100svh - 150px); }
  .ck .op-n { font-size: 20px; }
}
</style>

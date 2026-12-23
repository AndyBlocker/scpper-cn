<template>
  <div class="a26" :style="{ '--cur-bg': cur.bg, '--cur-fg': cur.fg }">
    <header class="a26-hd" :inert="indexOpen || shareOpen" :style="{ '--l': tone.l[0], '--lf': tone.l[1], '--r': tone.r[0], '--rf': tone.r[1], '--cut': `${tone.cut}px` }">
      <span class="a26-hd-t">{{ cur.section }} · {{ cur.title }}</span>
      <div class="a26-hd-r">
        <button v-if="me && cur.id.startsWith('me-')" ref="shareBtn" type="button" class="a26-hd-idx on" aria-haspopup="dialog" @click="shareOpen = true">分享</button>
        <button ref="idxBtn" type="button" class="a26-hd-idx" aria-haspopup="dialog" @click="indexOpen = true">
          目录 <span class="num">{{ active + 1 }} / {{ pages.length }}</span>
        </button>
      </div>
    </header>

    <main ref="deckRef" class="a26-deck" tabindex="-1" :inert="indexOpen || shareOpen" @scroll.passive="onScroll">
      <section v-if="!site" id="error" data-slide :data-tone="`${PAL.navy}|${PAL.white}`" class="a26-pg" :style="{ '--bg': PAL.navy, '--fg': PAL.white }">
        <div class="pg-in solo">
          <div class="pg-lead">
            <Annual2026Block :b="{ ty: 'hero', label: '年度数据暂时无法加载', sub: '请稍后再来。' }" />
          </div>
        </div>
      </section>

      <template v-else>
        <section
          v-for="pg in pages"
          :id="pg.id"
          :key="pg.id"
          data-slide
          :data-tone="`${pg.bg}|${pg.fg}`"
          class="a26-pg"
          :class="[pg.kind && `k-${pg.kind}`, { split: pg.lc, opened: pg.open }]"
          :style="{ '--bg': pg.bg, '--fg': pg.fg }"
          :aria-label="pg.title"
        >
          <!-- 封面 -->
          <div v-if="pg.kind === 'cover'" class="cv">
            <div class="cv-text">
              <p class="cv-k">SCP 中文站年度总结</p>
              <h1 class="cv-year num" aria-label="2026">
                <span v-for="(ch, i) in '2026'" :key="i" :style="{ '--i': i }" aria-hidden="true">{{ ch }}</span>
              </h1>
              <p class="cv-sub">关键词</p>
            </div>
            <figure class="cv-waffle">
              <div class="wf" :style="{ '--cols': waffle.cols, '--wcols': waffle.wcols }" aria-hidden="true">
                <i v-for="(c, i) in waffle.tiles" :key="i" :style="{ background: c, '--i': i }" />
              </div>
            </figure>
          </div>

          <!-- 进入个人部分 -->
          <div v-else-if="pg.kind === 'banner'" class="bn">
            <div class="bn-ribbon" aria-hidden="true">
              <svg viewBox="0 0 390 250" preserveAspectRatio="none"><path d="M-20 120 C 60 60, 150 180, 230 110 S 360 60, 420 120 L 420 210 C 340 150, 250 260, 170 190 S 40 160, -20 220 Z" /></svg>
              <span>你的 2026</span>
            </div>
            <div class="bn-body" :class="{ two: !me && noRecord }">
              <template v-if="me">
                <Annual2026People :people="[me]" :size="88" />
                <p class="bn-name">{{ me.name }}</p>
                <p v-if="sinceLine" class="bn-sub">{{ sinceLine }}</p>
                <button v-if="mePages.length" type="button" class="pill ink" @click="goId(mePages[0]!.id)">往下看 <span aria-hidden="true">↓</span></button>
              </template>
              <template v-else-if="noRecord">
                <p class="bn-name">还没有记录</p>
                <p class="bn-sub">1 月 1 日到 {{ asOfLabel }}，没有找到你的投票、发帖或编辑。<br>投一票，明年这里就有你了。</p>
                <div v-if="topThree.length" class="bn-list">
                  <Annual2026Block :b="{ ty: 'h', text: '今年分数最高的三篇原创' }" />
                  <Annual2026Block :b="{ ty: 'list', items: topThree }" />
                </div>
              </template>
              <template v-else-if="userError">
                <p class="bn-sub">{{ userError }}</p>
                <button type="button" class="pill ink" :disabled="userLoading" @click="loadUser(lastWid)">重新加载</button>
              </template>
              <p v-else-if="userLoading" class="bn-sub">正在加载你的数据…</p>
              <p v-else class="bn-sub">登录 Wikidot 后打开这个页面，就能看到你自己的年度数据。</p>
            </div>
          </div>

          <!-- 结尾 -->
          <div v-else-if="pg.kind === 'end'" class="fin" :class="{ 'has-card': me }">
            <Annual2026Share v-if="me" :cards="cards" :name="me.name" :link="myLink" :make="makeCard" :copy-text="copyText"><p class="end-t">明年见。</p></Annual2026Share>
            <p v-if="!me" class="end-t">明年见。</p>
            <div v-if="!me" class="end-cards">
              <div v-for="m in summary" :key="m.k" :style="{ background: m.bg }">
                <div class="k">{{ m.k }}</div>
                <div class="v num">{{ m.v }}</div>
              </div>
            </div>
            <div class="end-actions">
              <NuxtLink to="/" target="_blank" class="txtbtn">去 SCPPER 看完整数据</NuxtLink>
              <button type="button" class="txtbtn" @click="go(0)">回到开头</button>
            </div>
            <details class="end-note">
              <summary>口径说明</summary>
              <p>统计范围 2026 年 1 月 1 日至 {{ asOfLabel }}，同比为 2025 年同期。投票按 UTC 日期计，一天从北京时间早上 8 点算起。全站的作品数不含已经删除的。第一票按首次投票当天算，同一天投的几篇都算。2022 年以前的部分投票是后来集中补记的，不知道具体哪一年，“多年 +1 的作者”没有算这些票。“投票最像”比较的是今年 +1 过的作品，只在 +1 数量相近的人之间比。关键词由程序分词得出，全站作品只用原创，去掉了虚词、代码和用户名；评论按条计，同一条里重复只算一次。流行词的倍数，是它在今年原创作品里的出现比例除以 2021–2025 年的比例。最短的原创按源代码长度比较。钟点只统计“凌晨两点”这类写法。首次活动、活跃天数和一周后的活动按 UTC 日期算。《三体》三部曲按 88.1 万字计算。个人的字数是今年投过票、没有删除的作品的正文汉字数。“发布当天”按 UTC 日期算。</p>
            </details>
          </div>

          <!-- 普通页：左侧主数字（桌面端固定），右侧细节 -->
          <template v-else>
            <Annual2026Open v-if="pg.open" :o="pg.open" :data-tone="`${pg.open.bg}|${pg.open.fg}`" />
            <div v-if="pg.blocks.length" class="pg-in" :class="{ solo: !pg.wide && !mainOf(pg).length, wide: pg.wide }">
              <div v-if="leadOf(pg).length" class="pg-lead" :data-tone="pg.lc ? pg.lc.join('|') : undefined" :style="pg.lc ? { background: pg.lc[0], color: pg.lc[1] } : undefined">
                <div class="pg-lead-in"><Annual2026Block v-for="(b, i) in leadOf(pg)" :key="i" :b="b" /></div>
              </div>
              <div v-if="mainOf(pg).length" class="pg-main">
                <Annual2026Block v-for="(b, i) in mainOf(pg)" :key="i" :b="b" />
              </div>
            </div>
          </template>
        </section>
      </template>
    </main>

    <Transition name="a26-ix">
      <div v-if="shareOpen && me" class="a26-ix" role="dialog" aria-modal="true" aria-label="分享" @click.self="shareOpen = false">
        <div class="a26-ix-in">
          <div class="a26-ix-head">
            <span>分享</span>
            <button ref="shareClose" type="button" @click="shareOpen = false">关闭</button>
          </div>
          <Annual2026Share :cards="cards" :start="cardFor[cur.id]" :name="me.name" :link="myLink" :make="makeCard" :copy-text="copyText" />
        </div>
      </div>
    </Transition>

    <Transition name="a26-ix">
      <div v-if="indexOpen" class="a26-ix" role="dialog" aria-modal="true" aria-label="目录" @click.self="indexOpen = false">
        <div class="a26-ix-in">
          <div class="a26-ix-head">
            <span>目录</span>
            <button ref="idxClose" type="button" @click="indexOpen = false">关闭</button>
          </div>
          <ol class="a26-ix-list">
            <li v-for="(p, i) in pages" :key="p.id">
              <button type="button" :class="{ cur: i === active }" @click="indexOpen = false; go(i)">
                <i :style="{ background: p.bg }" />
                <span class="n num">{{ i + 1 }}</span>
                <span class="t">{{ p.title }}</span>
                <span class="s">{{ p.section }}</span>
              </button>
            </li>
          </ol>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { A26Block, A26Category, A26Img, A26Page, A26Person, A26Ref, A26Site, A26Tie, A26Tile, A26TrendWord, A26User, A26Wall, A26Work } from '~/composables/useAnnual2026'
import { CAT_COLORS, PAL, dayLabel, fmtGrowth, fmtInt, fmtPct, fmtWan, isoDay } from '~/composables/useAnnual2026'
import { useAuth } from '~/composables/useAuth'
import { normalizeBffBase, resolveAssetUrl } from '~/utils/assetUrl'
import type { A26CardKey } from '~/utils/annual2026Card'
import { annual2026Card, annual2026Cards } from '~/utils/annual2026Card'
import furnitureNote from '~/assets/annual2026/furniture-note.webp'

definePageMeta({ layout: 'blank' })
useHead({
  title: '2026 年度总结',
  meta: [{ name: 'description', content: 'SCP 中文站 2026 年度数据：各类作品、年度高分、竞赛、翻译、投票、新用户与讨论区，以及个人数据。' }]
})

const nuxtApp = useNuxtApp()
const { $bff } = nuxtApp
if (import.meta.client && !nuxtApp.isHydrating) (window as any).__a26Moved = 0 // 从站内其他页面进来，重新计
const bffBase = normalizeBffBase((useRuntimeConfig().public as any)?.bffBase)
const { user: authUser, fetchCurrentUser } = useAuth()
const { data: siteData, refresh: refreshSite } = await useAsyncData('annual2026-site', () => ($bff as any)('/annual-summary/2026/site.json', { retry: 2, retryDelay: 300 }) as Promise<A26Site>)
const site = computed(() => siteData.value || null)
// 服务端那次没取到时，浏览器里再取一次，不让读者停在"暂时无法加载"
onMounted(() => { if (!siteData.value) refreshSite() })

// ---------- 小工具 ----------
type Maybe<T> = T | false | null | undefined | 0 | ''
const nn = <T,>(arr: Maybe<T>[]) => arr.filter(Boolean) as T[]
const pct0 = (x?: number | null) => fmtPct(x ?? null, 0)
const signed = (n?: number | null) => (n == null ? '–' : `${n >= 0 ? '+' : '−'}${fmtInt(Math.abs(n))}`)
const signedHalf = (n: number) => (Number.isInteger(n) ? signed(n) : `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`)
/** 以万为单位的数字部分 */
const wan = (n: number) => fmtInt(n / 1e4)
const authorLine = (w: A26Work) => w.authors.map(a => a.name).join('、')
/** 整个词一起换行：空格换成不断行空格，连字符和汉字之间加不断行标记；太长放不下时仍可断开 */
const keep = (t: string) => t.replace(/ /g, '\u00A0').replace(/[-\u4E00-\u9FFF](?=.)/g, '$&\u2060')
/** 作品配图的缩略图地址 */
const pic = (im?: A26Img) => im && resolveAssetUrl(`/page-images/${im[0]}`, bffBase, { variant: 'low' })
/** 头像墙；total 是全部人数。最多 77 格，手机 7 列、电脑 11 列都正好排满；大头像占 4 格，最后一格是没列出的人数 */
function wallBlocks(text: string, wall: A26Wall | undefined, total: number): (A26Block | false)[] {
  if (!wall?.length) return []
  const big = total >= 24 ? wall.slice(0, 3).filter(x => x[2] >= 3).length : 0
  const show = total + big * 3 <= 77 ? wall : wall.slice(0, 76 - big * 3)
  return [
    { ty: 'h', text },
    { ty: 'avatars', items: show.map(([wid, name]) => ({ wid, name })), big, more: Math.max(0, total - show.length) }
  ]
}
/** 小字里的署名：头像 + 名字，tail 接在名字后面；作者超过 3 位时只列 3 位并写明总人数 */
const byline = (w: { authors: A26Person[]; na?: number }, tail = ''): { s: string; by: A26Person[] } => {
  const names = w.authors.map(a => keep(a.name)).join('、') + (w.na ? `\u00A0等 ${w.na} 人` : '')
  return { s: names + (tail ? `${names ? '\u00A0· ' : ''}${keep(tail)}` : ''), by: w.authors }
}
/** 代表作的一行 */
const repRow = (w: A26Work) => ({ n: '', t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w), v: signed(w.rating) })
/** 提到别人的页面时：标题、副标题、作者、年份 */
const refRow = (r: A26Ref, tail = `${r.year} 年`) => ({ t: r.title, t2: r.sub, to: `/page/${r.wid}`, ...byline(r, `${tail}${r.kind === 'translation' ? '\u00A0· 翻译' : ''}`) })
const kindLabel = (k: string) => (k === 'original' ? '原创' : k === 'translation' ? '翻译' : k)
// 个人关键词按次数从多到少排，主词和词墙里最大的词保持一致
function byCount<T extends [string, number, ...number[]]>(items?: T[]): T[] {
  return [...(items || [])].sort((x, y) => y[1] - x[1])
}
const argmax = (a: number[]) => a.reduce((bi, v, i) => (v > (a[bi] ?? -Infinity) ? i : bi), 0)
const dayIndex = (start: string, iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 864e5)
const md = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return `${m}/${d}` }
const shortSection = (s: string) => s.replace(/^帮助：/, '')
const waitPhrase = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} 分钟` : `${Number(h.toFixed(1))} 小时`)
const hourPhrase = (h: number) => (h < 5 ? `凌晨 ${h} 点` : h < 9 ? `早上 ${h} 点` : h < 12 ? `上午 ${h} 点` : h === 12 ? '中午 12 点' : h < 18 ? `下午 ${h - 12} 点` : h < 22 ? `晚上 ${h - 12} 点` : `深夜 ${h - 12} 点`)
const ratioTxt = (r: number) => (Number.isInteger(r) ? String(r) : r.toFixed(1))

const CAT_LONG: Record<string, string> = { scp: 'SCP', tale: '故事', goi: 'GoI 格式', wanderers: '被放逐者的图书馆', art: '艺术作品', article: '文章' }
const CAT_SHORT: Record<string, string> = { scp: 'SCP', tale: '故事', goi: 'GoI', wanderers: '图书馆', art: '艺术', article: '文章' }
const USER_CAT_SHORT: Record<string, string> = { 'GoI 格式': 'GoI', 被放逐者: '图书馆', 流浪者: '图书馆' }
const USER_CAT_C: Record<string, string> = { SCP: PAL.sky, 故事: PAL.yellow, 'GoI 格式': PAL.violet, 被放逐者: PAL.green, 流浪者: PAL.green, 艺术: PAL.pink, 文章: PAL.gray }
const FIRST_DID: Record<string, string> = { vote: '投出第一票', forum_post: '发出第一个帖', revision: '第一次编辑页面', attribution: '发表第一篇作品' }
// 图书馆书架上单独上色的前三种典籍
const BOOK_C = [PAL.orange, PAL.yellow, PAL.sky]
/** 《三体》三部曲的字数（起点读书标注 88.1 万字） */
const SANTI = 881000
const SHEET = 500
/** 字数分档的短写法，顺序和 extras.py 的 LEN_BINS 一致 */
const BIN_SHORT = ['不到 1 千', '1–2 千', '2–4 千', '4–8 千', '8 千–1.6 万', '超过 1.6 万']
const SPECTRUM = [PAL.ink, '#555555', '#9A9A9A', PAL.sky, PAL.orange]
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1))
/** 项目等级沿用惯用色：绿、黄、红 */
const CLASS_C: Record<string, string> = { Safe: PAL.green, Euclid: PAL.yellow, Keter: '#D9362B', 机密分级: PAL.ink, 无效化: '#8D8D8D', Thaumiel: PAL.violet }
const CONTEST_C = [PAL.sky, PAL.yellow, PAL.green, PAL.violet, PAL.pink, PAL.orange]

const W = (o: Omit<A26Page, 'section' | 'bg' | 'fg'> & Partial<Pick<A26Page, 'section' | 'bg' | 'fg'>>): A26Page => ({ section: '全站', bg: PAL.white, fg: PAL.ink, ...o })
const leadOf = (pg: A26Page) => pg.blocks.filter(b => b.lead)
const mainOf = (pg: A26Page) => pg.blocks.filter(b => !b.lead)

const asOfLabel = computed(() => (site.value ? dayLabel(site.value.asOf, 0) : ''))
const liveTotal = computed(() => (site.value?.composition || []).reduce((a, c) => a + c.orig + c.transl, 0))

// 封面方块：每格 20 篇，按类别成片
const waffle = computed(() => {
  const per = 20
  const tiles: string[] = []
  const comp = [...(site.value?.composition || [])].sort((a, b) => (b.orig + b.transl) - (a.orig + a.transl))
  for (const c of comp) {
    const n = Math.round((c.orig + c.transl) / per)
    for (let i = 0; i < n; i++) tiles.push(CAT_COLORS[c.cat] || PAL.gray)
  }
  // 列数选让最后一行空得最少的
  const best = (from: number, to: number) => {
    let c = from
    for (let k = from; k <= to; k++) if ((k - tiles.length % k) % k < (c - tiles.length % c) % c) c = k
    return c
  }
  return { tiles, cols: best(16, 18), wcols: best(18, 24) }
})

// ---------- 全站：作品在前，然后是投票、社区 ----------
const sitePages = computed<A26Page[]>(() => {
  const s = site.value
  if (!s) return []
  const t = s.totals
  const start = s.calendar.start
  const comp = [...s.composition].sort((a, b) => (b.orig + b.transl) - (a.orig + a.transl))
  const total = liveTotal.value || 1
  const ex = s.extra
  const ft = s.features
  const cv = s.calendar.votes
  const works: A26Page[] = []
  const voting: A26Page[] = []
  const people: A26Page[] = []
  const Work = (o: Parameters<typeof W>[0]) => works.push(W({ section: '作品', ...o }))
  const Vote = (o: Parameters<typeof W>[0]) => voting.push(W({ section: '投票', ...o }))
  const Soc = (o: Parameters<typeof W>[0]) => people.push(W({ section: '社区', ...o }))

  const yoy = (v: [number, number]) => `同比 ${fmtGrowth(v[0], v[1])}`
  const INK: [string, string] = [PAL.ink, PAL.white]
  const on = (bg: string): [string, string] => [bg, PAL.ink]

  // 概览：一屏色块
  Work({ id: 'overview', title: '概览', bg: PAL.ink, fg: PAL.white, blocks: [], open: { ty: 'bento', bg: PAL.ink, fg: PAL.white, rows: 3, tiles: [
    { k: '今年发布的作品', v: fmtInt(total), u: '篇', bg: PAL.green, fg: PAL.ink, w: 6, h: 3, mw: 2, parts: [
      { k: '原创', v: fmtInt(t.liveOriginals[1]), d: yoy(t.liveOriginals), n: t.liveOriginals[1], bg: PAL.ink, fg: PAL.white },
      { k: '翻译', v: fmtInt(t.liveTranslations[1]), d: yoy(t.liveTranslations), n: t.liveTranslations[1], bg: PAL.white, fg: PAL.ink }
    ] },
    { k: '投票', v: wan(t.votes[1]), u: '万票', chip: yoy(t.votes), s: `${fmtInt(t.voters[1])} 人投过票`, bg: PAL.sky, fg: PAL.ink, w: 6, mw: 2 },
    { k: '发帖', v: fmtInt(t.posts[1]), u: '条', chip: yoy(t.posts), s: `${fmtInt(t.posters[1])} 人发过帖`, bg: PAL.orange, fg: PAL.ink, w: 3 },
    { k: '编辑', v: fmtInt(t.revisions[1]), chip: yoy(t.revisions), s: `${fmtInt(t.editors[1])} 人编辑过页面`, bg: PAL.yellow, fg: PAL.ink, w: 3 },
    { k: '平均每天发布', v: (total / (cv.length || 1)).toFixed(1), u: '篇', bg: PAL.pink, fg: PAL.ink, w: 3 },
    { k: '新用户', v: fmtInt(s.newcomers.n), u: '位', chip: yoy(t.newUsers), bg: PAL.violet, fg: PAL.ink, w: 3 }
  ] } })

  // 作品构成
  const big = comp[0]
  Work({ id: 'composition', title: '作品构成', bg: PAL.ink, fg: PAL.white, lc: on(PAL.white), blocks: nn<A26Block>([
    big && { ty: 'hero', lead: true, label: '发布最多的类别', big: CAT_SHORT[big.cat] || big.label, text: true, sub: `${fmtInt(big.orig + big.transl)} 篇，占全部新作的 ${pct0((big.orig + big.transl) / total)}。` },
    { ty: 'mirror', lead: true, items: comp.map(c => ({ k: CAT_SHORT[c.cat] || c.label, up: c.orig, dn: c.transl, c: CAT_COLORS[c.cat] || PAL.gray })) },
    { ty: 'h', text: '每月发布' },
    { ty: 'stream', ht: 430, labels: MONTHS, items: comp.map(c => ({ k: CAT_SHORT[c.cat] || c.label, c: CAT_COLORS[c.cat] || PAL.gray, v: MONTHS.map((_, m) => (s.categories[c.cat]?.monthly[m] || [0, 0]).reduce((a, x) => a + x, 0)) })) }
  ]) })

  // ---- 各类别 ----
  const catGrid = (d: A26Category): A26Block => ({ ty: 'grid', lead: true, size: 'l', items: [{ v: fmtInt(d.orig), k: '原创' }, { v: fmtInt(d.transl), k: '翻译' }, { v: signed(d.median), k: '评分中位数' }, { v: signed(d.mean == null ? null : Math.round(d.mean)), k: '评分平均数' }] })
  const poster = (w: A26Work, k: string, bg: string, fg: string): A26Block => ({ ty: 'poster', k, v: signed(w.rating), t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w), img: pic(w.img), bg, fg })
  // 榜上原创和翻译都有时才标明是哪一种
  const rank = (ws: A26Work[], from = 0) => ws.map((w, i) => ({ n: String(i + 1 + from), t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w, new Set(ws.map(x => x.kind)).size > 1 ? kindLabel(w.kind) : ''), v: signed(w.rating) }))
  const makers = (d: A26Category): A26Block => ({ ty: 'duo', cells: nn([
    d.authors.length > 0 && { text: '作者', note: '总分', items: d.authors.slice(0, 3).map((a, i) => ({ n: String(i + 1), t: a.name, av: a, to: a.wid ? `/user/${a.wid}` : undefined, s: `${a.works} 篇`, v: signed(a.rating) })) },
    d.translators.length > 0 && { text: '译者', note: '篇数', items: d.translators.slice(0, 3).map((a, i) => ({ n: String(i + 1), t: a.name, av: a, to: a.wid ? `/user/${a.wid}` : undefined, s: `总分 ${signed(a.rating)}`, v: `${a.works} 篇` })) }
  ]) })
  // 特色作品：最长、讨论最多、修改最多、合著最多
  const FEAT = {
    longest: ['篇幅最长', (n: number) => (n >= 1e4 ? [(n / 1e4).toFixed(1), '万字'] : [fmtInt(n), '字'])],
    discussed: ['讨论最多', (n: number) => [fmtInt(n), '条评论']],
    revised: ['修改次数最多', (n: number) => [fmtInt(n), '次']],
    coauthors: ['合著人数最多', (n: number) => [fmtInt(n), '位作者']]
  } as const
  // 同一篇作品的配图全站只出现一次：每月最高分的时间轴 > 特色卡片、艺术作品 > 照片墙
  const monthShown = new Set((ft?.monthTop || []).filter(w => w.img).map(w => w.wid))
  const featShown = new Set(Object.values(ft?.feats || {}).flatMap(c => Object.values(c)).filter(w => w?.img).map(w => w!.wid))
  const trendShown = new Set([s.trending?.cover.img, ...(s.trending?.cover.strip || []), ...(s.trending?.cards || []).map(c => c.img)].map(x => x?.asset))
  type FeatCard = Extract<A26Block, { ty: 'feats' }>['items'][number]
  const feat = (cat: string, key: keyof typeof FEAT, k?: string): FeatCard | null => {
    const w = ft?.feats[cat]?.[key]
    if (!w) return null
    const [v, u] = FEAT[key][1](w.n)
    return { k: k || FEAT[key][0], v: v!, u: u!, t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w), wall: w.all, img: monthShown.has(w.wid) ? undefined : pic(w.img) }
  }
  const feats = (items: (FeatCard | false | null | undefined)[], bg: string = PAL.ink, fg: string = PAL.white): A26Block | null => {
    const x = nn(items)
    return x.length ? { ty: 'feats', items: x, bg, fg } : null
  }

  // SCP：编号格开场，然后是等级、标签
  const scp = s.categories.scp
  if (scp) {
    const oc = [...(scp.objectClass || [])].sort((a, b) => b[1] - a[1])
    const ocMain = oc.filter(([k]) => CLASS_C[k])
    const ocRest = oc.filter(([k]) => !CLASS_C[k]).reduce((a, o) => a + o[1], 0)
    const classes = [...ocMain, ...(ocRest ? [['其余', ocRest] as [string, number]] : [])]
    const sl = ex?.slots
    Work({ id: 'cat-scp', title: 'SCP', lc: on(PAL.sky), open: sl && s.slots?.length ? { ty: 'slots', bg: PAL.navy, fg: PAL.white, start: sl.start, slots: s.slots, subs: s.slotSubs || {}, head: { k: `SCP-CN-${sl.start} 到 ${sl.start + 999}，今年发布`, v: fmtInt(sl.new), u: '篇' }, legend: [
      { k: '今年发布', c: PAL.sky }, { k: '往年发布', n: sl.old, c: '#5B6A97' }, { k: '空缺', n: sl.empty, c: 'none' }, { k: '分数最高的 5 篇', c: PAL.yellow }
    ] } : undefined, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '今年发布的 SCP', big: fmtInt(scp.n), unit: '篇' },
      catGrid(scp),
      classes.length > 0 && { ty: 'h', lead: true, text: '项目等级' },
      classes.length > 0 && { ty: 'pie', lead: true, items: classes.map(([k, v]) => ({ k, v, label: fmtInt(v), c: CLASS_C[k] || PAL.white })) },
      scp.top[0] && poster(scp.top[0], '分数最高', PAL.ink, PAL.white),
      { ty: 'list', items: rank(scp.top.slice(1), 1) },
      !!ft?.scpTags.length && { ty: 'h', text: '原创 SCP 的常见标签', note: '篇数' },
      !!ft?.scpTags.length && { ty: 'bubbles', items: ft.scpTags.map(([k, n]) => ({ k, n })) },
      feats([feat('scp', 'discussed'), feat('scp', 'longest'), feat('scp', 'revised')], PAL.sky, PAL.ink),
      makers(scp)
    ]) })
  }

  // 故事：六句开头
  const tale = s.categories.tale
  if (tale) {
    const BAND: [string, string][] = [[PAL.ink, PAL.white], [PAL.orange, PAL.ink], [PAL.white, PAL.ink], [PAL.navy, PAL.sky], [PAL.pink, PAL.ink], [PAL.ink, PAL.yellow]]
    Work({ id: 'cat-tale', title: '故事', lc: on(PAL.yellow), open: { ty: 'bands', bg: PAL.yellow, fg: PAL.ink, head: { k: '故事', v: fmtInt(tale.n), u: '篇' }, items: (ft?.quotes || []).map((q, i) => ({ q: q.q, t: `《${q.title}》`, to: `/page/${q.wid}`, ...byline(q), bg: BAND[i % 6]![0], fg: BAND[i % 6]![1] })) }, blocks: nn<A26Block>([
      catGrid(tale),
      { ty: 'h', text: '分数最高的故事' },
      { ty: 'list', items: rank(tale.top) },
      feats([feat('tale', 'longest'), feat('tale', 'coauthors'), feat('tale', 'discussed')], PAL.orange, PAL.ink),
      makers(tale)
    ]) })
  }

  // GoI 格式：按组织
  const goi = s.categories.goi
  if (goi) {
    const org = ft?.goi
    Work({ id: 'cat-goi', title: 'GoI 格式', bg: PAL.ink, fg: PAL.white, lc: on(PAL.violet), open: org && { ty: 'tree', bg: PAL.violet, fg: PAL.ink, head: { k: 'GoI 格式', v: fmtInt(goi.n), u: '篇', s: `来自 ${org.orgs} 个组织` }, items: org.top.slice(0, 12).map(([k, n], i) => ({ k, n, c: i === 0 ? PAL.ink : i < 4 ? PAL.yellow : PAL.white, fg: i === 0 ? PAL.white : PAL.ink })) }, blocks: nn<A26Block>([
      catGrid(goi),
      goi.top[0] && { ...poster(goi.top[0], '分数最高', PAL.yellow, PAL.ink), lead: true },
      { ty: 'h', text: '高分作品' },
      { ty: 'list', items: rank(goi.top.slice(1), 1) },
      feats([feat('goi', 'longest'), feat('goi', 'revised')], PAL.yellow, PAL.ink),
      makers(goi)
    ]) })
  }

  // 被放逐者的图书馆：书架开场，然后是典籍
  const lib = s.categories.wanderers
  if (lib) {
    const L = ft?.library
    const nBooks = 3 // 单独上色的典籍数
    const shelfC = (b: number) => (b === -1 ? PAL.white : b >= 0 && b < nBooks ? BOOK_C[b]! : PAL.green)
    Work({ id: 'cat-wanderers', title: '图书馆', lc: on(PAL.green), open: L && { ty: 'books', bg: '#10382A', fg: PAL.white, head: { k: '被放逐者的图书馆', v: fmtInt(lib.n), u: '篇' }, legend: [...L.books.slice(0, nBooks).map(([k], i) => ({ k, c: shelfC(i) })), { k: '其他原创', c: shelfC(99) }, { k: '翻译', c: shelfC(-1) }], months: Array.from({ length: 12 }, (_, i) => ({ m: i + 1, books: L.shelf.filter(x => x[0] === i + 1).map(x => ({ h: 0.3 + 0.7 * Math.min(1, Math.sqrt(x[1] / 16000)), c: shelfC(x[2]), to: `/page/${x[3]}`, t: `《${x[4]}》${x[5]}，${fmtInt(x[1])} 字` })) })) }, blocks: nn<A26Block>([
      catGrid(lib),
      !!L?.books.length && { ty: 'h', lead: true, text: '典籍', note: '今年收录的篇数' },
      !!L?.books.length && { ty: 'spines', lead: true, items: L.books.slice(0, 5).map(([k, n], i) => ({ k, n, c: i < nBooks ? shelfC(i) : PAL.ink })) },
      lib.top[0] && poster(lib.top[0], '分数最高', PAL.ink, PAL.white),
      { ty: 'list', items: rank(lib.top.slice(1), 1) },
      feats([feat('wanderers', 'longest'), feat('wanderers', 'revised')], PAL.green, PAL.ink),
      makers(lib)
    ]) })
  }

  // 艺术作品和文章：画廊开场
  const art = s.categories.art
  const article = s.categories.article
  if (art && article) {
    const mag = ft?.magazine
    const split = (d: A26Category) => `原创 ${fmtInt(d.orig)}，翻译 ${fmtInt(d.transl)}`
    Work({ id: 'cat-art', title: '艺术作品和文章', bg: PAL.pink, lc: INK, open: ft?.gallery.length ? { ty: 'blocks', bg: PAL.pink, fg: PAL.ink, head: { k: '艺术作品', v: fmtInt(art.n), u: '篇' }, blocks: [
      { ty: 'gallery', cols: 5, items: ft.gallery.filter(g => !monthShown.has(g.wid)).map(g => ({ src: resolveAssetUrl(`/page-images/${g.asset}`, bffBase, { variant: 'low' }), w: g.w, h: g.h, t: g.title, to: `/page/${g.wid}`, ...byline(g) })) }
    ] } : undefined, blocks: nn<A26Block>([
      { ty: 'h', lead: true, text: '分数最高的艺术作品', note: split(art) },
      { ty: 'list', lead: true, items: rank(art.top) },
      { ty: 'hero', label: '文章', big: fmtInt(article.n), unit: '篇', sub: `${split(article)}。` },
      { ty: 'list', items: rank(article.top) },
      feats([mag && { k: '今年出刊', v: fmtInt(mag.n), u: '期', t: mag.title, to: `/page/${mag.wid}`, ...byline(mag) }, feat('article', 'longest', '篇幅最长的文章')])
    ]) })
  }

  // 年度高分：立柱开场，然后每月一篇
  const top = s.topWorks
  const t0 = top.original[0]
  if (t0) {
    Work({ id: 'top', title: '年度高分', lc: on(PAL.yellow), open: { ty: 'towers', bg: PAL.navy, fg: PAL.white, head: { k: '最高分原创作品', v: t0.title, txt: true, by: t0.authors }, k: '原创高分作品', items: top.original.slice(0, 5).map(w => ({ t: w.title, to: `/page/${w.wid}`, v: signed(w.rating), n: w.rating, ...byline(w), c: CAT_COLORS[w.cat] || PAL.gray })) }, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '每个月分数最高的', big: '原创作品', text: true },
      !!ft?.monthTop.length && { ty: 'vtl', items: ft.monthTop.map(w => ({ k: `${w.m}月`, t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w, CAT_LONG[w.cat] || w.cat), img: pic(w.img), v: signed(w.rating), c: CAT_COLORS[w.cat] })) }
    ]) })
  }

  if (ft?.photos?.length) {
    Work({ id: 'photos', title: '配图', bg: PAL.ink, fg: PAL.white, wide: true, blocks: [
      { ty: 'hero', lead: true, label: '今年原创作品里的', big: '配图', text: true },
      { ty: 'photos', items: ft.photos.filter(g => !monthShown.has(g.wid) && !featShown.has(g.wid) && !trendShown.has(g.asset)).map(g => ({ src: pic([g.asset, g.w, g.h])!, w: g.w, h: g.h, t: g.title, to: `/page/${g.wid}`, ...byline(g) })) }
    ] })
  }

  // 篇幅：左边总数和首尾，右边一摞《三体》
  if (ex) {
    const L = ex.length
    const all = L.orig + L.transl
    const sets = Math.round(all / SANTI)
    const by = Object.entries(ft?.lengthByCat || {}).sort((a, b) => b[1] - a[1])
    const card = (k: string, x: typeof L.longest, v: string, u: string) => ({ k, v, u, t: x.title, t2: x.sub, to: `/page/${x.wid}`, ...byline(x, signed(x.rating)) })
    Work({ id: 'length', title: '篇幅', bg: PAL.orange, lc: INK, open: { ty: 'pile', bg: PAL.orange, fg: PAL.ink, sets, head: { k: '今年新作的总字数', v: wan(all), u: '万字', s: `约等于 ${sets} 套《三体》三部曲` }, stats: [
      { k: '原创', v: wan(L.orig), u: '万字' }, { k: '翻译', v: wan(L.transl), u: '万字' },
      card('最长的原创', L.longest, (L.longest.han / 1e4).toFixed(1), '万字'), card('50 分以上最短的原创', L.shortest, fmtInt(L.shortest.han), '字')
    ] }, blocks: nn<A26Block>([
      by.length > 0 && { ty: 'h', lead: true, text: '各类原创的字数中位数' },
      by.length > 0 && { ty: 'sheets', lead: true, items: by.map(([k, v]) => ({ k: CAT_SHORT[k] || k, n: Math.max(1, Math.round(v / SHEET)), label: fmtInt(v), c: CAT_COLORS[k] || PAL.gray })) },
      { ty: 'h', text: '字数与评分', note: '原创 SCP 和故事，评分中位数' },
      { ty: 'bend', items: L.bins.map((b, i) => ({ k: BIN_SHORT[i] || b.label, v: b.median, label: signedHalf(b.median) })) }
    ]) })
  }

  // 竞赛：一场一段的时间轴
  if (s.contests.length) {
    const ce = s.contests.reduce((a, c) => a + c.entries, 0)
    Work({ id: 'contests', title: '竞赛', bg: PAL.navy, fg: PAL.white, blocks: [], open: { ty: 'contests', bg: PAL.navy, fg: PAL.white, head: { k: `${s.contests.length} 场竞赛的原创参赛作品`, v: fmtInt(ce), u: '篇' }, items: s.contests.map((c, i) => ({
      name: c.name, to: c.hub ? `/page/${c.hub}` : undefined, from: md(c.first), till: md(c.last), n: fmtInt(c.entries), s: `${fmtInt(c.authors)} 位作者`, c: CONTEST_C[i % CONTEST_C.length]!, img: pic(c.poster), w: c.poster?.[1], h: c.poster?.[2], pos: c.pos, note: c.tag === '2026家具城' ? { src: furnitureNote, alt: '主办方说明：家具城并非竞赛！！！乃是活动' } : undefined,
      top: c.top ? { t: c.top.title, t2: c.top.sub, to: `/page/${c.top.wid}`, v: signed(c.top.rating), ...byline(c.top) } : undefined
    })) } })
  }

  // 合著：头像关系图开场
  const co = s.coauthors
  if (co) {
    Work({ id: 'coauthors', title: '合著', lc: on(PAL.pink), open: { ty: 'coauthors', bg: PAL.yellow, fg: PAL.ink, net: co, head: { k: '今年的合著原创', v: fmtInt(co.works), u: '篇', s: `${fmtInt(co.people.length)} 位作者参与` } }, blocks: nn<A26Block>([
      { ty: 'h', lead: true, text: '合作过的作者最多' },
      { ty: 'list', lead: true, items: co.most.map((a, i) => ({ n: String(i + 1), t: a.name, av: a, to: a.wid ? `/user/${a.wid}` : undefined, s: `合著 ${fmtInt(a.works)} 篇`, v: `${fmtInt(a.n)} 人` })) },
      { ty: 'h', text: '一起写得最多的两个人' },
      { ty: 'list', items: co.duo.map((d, i) => ({ n: String(i + 1), t: d.people.map(p => p.name).join(' 和 '), avs: d.people, v: `${fmtInt(d.n)} 篇` })) },
      { ty: 'h', text: '分数最高的合著' },
      { ty: 'list', items: rank(co.top) }
    ]) })
  }

  // 翻译
  const tr = s.translation
  const trRest = tr.branches.reduce((a, b) => [a[0]! - b.y2025, a[1]! - b.y2026], [...t.liveTranslations])
  Work({ id: 'translation', title: '翻译', lc: on(PAL.violet), blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '今年发布的翻译', big: fmtInt(t.liveTranslations[1]), unit: '篇', chip: yoy(t.liveTranslations) },
    { ty: 'grid', lead: true, size: 'l', items: [
      { v: fmtInt(tr.translators[1]), k: '译者', d: `去年 ${fmtInt(tr.translators[0])}` },
      { v: fmtInt(tr.retranslation[1]), k: '重译', d: `去年 ${fmtInt(tr.retranslation[0])}` },
      { v: fmtInt(tr.series10[1]), k: 'SCP-9000 至 9999', d: `去年 ${fmtInt(tr.series10[0])}` },
      { v: fmtInt(s.exposure.translation.median), u: '票', k: '发布 30 天后的票数', d: `中位数，原创是 ${fmtInt(s.exposure.original.median)} 票` }
    ] },
    { ty: 'h', text: '各语种' },
    { ty: 'orbs', aLabel: '2025', bLabel: '2026', items: [...[...tr.branches].sort((a, b) => b.y2026 - a.y2026).map(b => ({ k: b.label, a: b.y2025, b: b.y2026, c: b.key === 'en' ? PAL.sky : b.key === 'jp' ? PAL.orange : PAL.violet })), { k: '其他', a: Math.max(0, trRest[0]!), b: Math.max(0, trRest[1]!), c: PAL.gray }] },
    top.translation.length > 0 && { ty: 'h', text: '分数最高的翻译' },
    top.translation.length > 0 && { ty: 'list', items: top.translation.slice(0, 5).map((w, i) => ({ n: String(i + 1), c: CAT_COLORS[w.cat], t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w, CAT_LONG[w.cat] || w.cat), v: signed(w.rating) })) }
  ]) })

  // 作品关键词：声波开场
  const kw = s.kw
  const w0 = kw?.works.wall[0]
  if (kw && w0) {
    const kc = s.kwic?.word === w0[0] && s.kwic.lines.length >= 6 ? s.kwic : undefined
    const wr = s.reps?.words || []
    Work({ id: 'kw-works', title: '作品关键词', bg: PAL.yellow, lc: on(PAL.sky), open: kc && { ty: 'kwic', bg: PAL.navy, fg: PAL.white, kwic: kc, head: { k: '今年原创作品里最常见的词', v: w0[0], txt: true, s: `在 ${fmtInt(w0[2])} 篇作品里出现了 ${fmtInt(w0[1])} 次` } }, blocks: nn<A26Block>([
      !kc && { ty: 'hero', lead: true, label: '今年原创作品里最常见的词', big: w0[0], text: true, sub: `在 ${fmtInt(w0[2])} 篇作品里出现了 ${fmtInt(w0[1])} 次。` },
      { ty: 'h', lead: true, text: '高频词', note: '出现次数' },
      { ty: 'wall', lead: true, items: kw.works.wall.slice(0, 25).map(([k, n]) => ({ k, n })) },
      wr.length > 0 && { ty: 'h', text: '代表作' },
      wr.length > 0 && { ty: 'reps', items: wr.map(x => ({ k: x.k, works: x.works.map(repRow) })) },
      { ty: 'h', text: '各类作品的特色词' },
      { ty: 'kwrows', items: kw.works.cats.filter(c => c.words.length >= 3).map(c => ({ k: CAT_SHORT[c.cat] || c.cat, c: CAT_COLORS[c.cat] || PAL.gray, words: c.words.slice(0, 7).map(w => w[0]) })) }
    ]) })
  }

  // 作品里写到的颜色、时间、动物
  const iw = s.inWorks
  if (iw) {
    const c0 = iw.colors[0]!
    Work({ id: 'colors', title: '颜色', bg: '#EFE6D6', blocks: [], open: { ty: 'wheel', bg: '#EFE6D6', fg: PAL.ink, head: { k: '原创作品里写到最多的颜色', v: `${c0[0]}色`, txt: true, s: `在 ${fmtInt(c0[3])} 篇作品里出现了 ${fmtInt(c0[2])} 次` }, items: iw.colors.map(([k, c, n]) => ({ k, v: n, label: fmtInt(n), c })) } })
    const h0 = argmax(iw.clock.map(h => h.length))
    const best = (a: number, b: number) => iw.years.filter(y => y[0] >= a && y[0] <= b).reduce((m, y) => (y[1] > m[1] ? y : m), [0, 0] as [number, number])
    const [y20, y21, yf] = [best(1900, 1999), best(2000, 2020), best(2027, 2099)]
    const eraYear = (y: number) => (y < 0 ? `公元前 ${-y}` : String(y))
    Work({ id: 'times', title: '时间', lc: [PAL.navy, PAL.white], open: { ty: 'skyline', bg: '#0B1030', fg: PAL.white, hours: iw.clock, head: { k: '原创作品里写到最多的钟点', v: hourPhrase(h0), txt: true, s: `${fmtInt(iw.clock[h0]!.length)} 篇作品写到` } }, blocks: nn<A26Block>([
      { ty: 'h', lead: true, text: '写到最多的年份' },
      { ty: 'grid', lead: true, size: 'l', items: [
        { v: String(y20[0]), k: '20 世纪', d: `${y20[1]} 篇` }, { v: String(y21[0]), k: '2000 至 2020 年', d: `${y21[1]} 篇` },
        { v: '2026', k: '今年', d: `${best(2026, 2026)[1]} 篇` }, { v: String(yf[0]), k: '未来', d: `${yf[1]} 篇` }
      ] },
      !!iw.ends?.length && { ty: 'h', lead: true, text: '最早和最晚的年份' },
      !!iw.ends?.length && { ty: 'list', lead: true, items: iw.ends.map(w => ({ n: '', t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w), v: `${eraYear(w.y)} 年` })) },
      { ty: 'h', text: '作品里写到的年份', note: '篇数' },
      { ty: 'decades', items: iw.years, eras: iw.eras, hi: [y20[0], y21[0], 2026, yf[0]] }
    ]) })
    const z0 = iw.zoo[0]!
    const icon = new Map(iw.zoo.map(z => [z[1], z[0]]))
    const ar = s.reps?.animals || []
    Work({ id: 'animals', title: '动物', bg: PAL.green, wide: true, blocks: ar.length ? [
      { ty: 'h', text: '代表作' },
      { ty: 'reps', items: ar.map(x => ({ k: x.k, icon: icon.get(x.k), works: x.works.map(repRow) })) }
    ] : [], open: { ty: 'blocks', bg: PAL.green, fg: PAL.ink, head: { k: '原创作品里写到最多的动物', v: z0[1], txt: true, s: `${fmtInt(z0[2])} 篇作品写到` }, blocks: [{ ty: 'zoo', items: iw.zoo.slice(0, 18) }] } })
  }

  // 流行词：照片开场，人物和地点用卡片，流行语用原句
  const td = s.trending
  if (td) {
    const times = (w: A26TrendWord) => (w.ratio == null ? '今年首次出现' : `×${ratioTxt(w.ratio)}`)
    const CARD_BG = [PAL.yellow, PAL.orange, PAL.white]
    const cards = [...td.cards].sort((a, b) => Number(b.word === '欧怀水' || b.word === '叶德霖') - Number(a.word === '欧怀水' || a.word === '叶德霖'))
    const im = (x: { asset: number; w: number; h: number }) => pic([x.asset, x.w, x.h])!
    Work({ id: 'words', title: '流行词', bg: PAL.violet, wide: true, open: td.cover.img ? { ty: 'photo', bg: PAL.ink, fg: PAL.white, word: td.cover.word, src: resolveAssetUrl(`/page-images/${td.cover.img.asset}`, bffBase), chip: `${fmtInt(td.cover.docs)} 篇作品写到它，${td.cover.ratio ? `出现的比例是往年的 ${ratioTxt(td.cover.ratio)} 倍` : '往年没有出现过'}`, credit: { t: `图片来自《${td.cover.img.work.title}》`, to: `/page/${td.cover.img.work.wid}`, ...byline(td.cover.img.work) }, strip: td.cover.strip.map(x => ({ src: im(x), t: x.work.sub ? `${x.work.title} ${x.work.sub}` : x.work.title, to: `/page/${x.work.wid}`, ...byline(x.work) })) } : undefined, blocks: [
      { ty: 'h', text: '人物、组织和地点', note: '与往年相比的倍数' },
      { ty: 'wcards', items: [
        ...cards.map(c => ({ k: c.word, x: times(c), note: `${c.note}，${fmtInt(c.docs)} 篇`, src: c.img ? im(c.img) : undefined, pos: c.word === '欧怀水' ? '50% 12%' : c.word === '叶德霖' ? '50% 18%' : '50% 40%', ...(c.img ? { t: c.img.work.sub ? `${c.img.work.title} ${c.img.work.sub}` : c.img.work.title, to: `/page/${c.img.work.wid}`, ...byline(c.img.work) } : {}), bg: PAL.white })),
        ...td.places.map((c, i) => ({ k: c.word, x: times(c), note: `${fmtInt(c.docs)} 篇`, bg: CARD_BG[i % 3]! }))
      ] }
    ] })
    const rs = td.phrases.map(p => p.ratio || 1)
    const lo = Math.min(...rs)
    const hi = Math.max(...rs)
    Work({ id: 'slang', title: '流行语', bg: PAL.ink, fg: PAL.white, lc: on(PAL.green), blocks: [
      { ty: 'h', lead: true, text: '流行语' },
      { ty: 'chat', lead: true, items: td.slang.map(x => ({ k: x.word, x: times(x), q: x.q, ...(x.work ? { t: x.work.title, to: `/page/${x.work.wid}`, ...byline(x.work) } : {}) })) },
      { ty: 'h', text: '今年多起来的描写', note: '与往年相比的倍数' },
      { ty: 'ratios', items: td.phrases.map(p => ({ k: p.word, x: times(p), s: hi > lo ? Number((((p.ratio || lo) - lo) / (hi - lo)).toFixed(3)) : 0.5 })) }
    ] })
  }

  // 引用：链接关系图开场
  const ci = s.citations
  const cited = (c: A26Ref & { n: number }, i: number) => ({ n: String(i + 1), ...refRow(c), v: `${c.n} 次` })
  Work({ id: 'links', title: '引用', lc: on(PAL.orange), open: s.links && { ty: 'net', bg: PAL.navy, fg: PAL.white, net: s.links, head: { k: '链接到他人作品的新作', v: fmtInt(ci.citing), u: '篇' } }, blocks: nn<A26Block>([
    ci.new.length > 0 && { ty: 'h', lead: true, text: '被引用最多的新作' },
    ci.new.length > 0 && { ty: 'list', lead: true, items: ci.new.map((c, i) => ({ n: String(i + 1), t: c.title, t2: c.sub, to: `/page/${c.wid}`, ...byline(c, c.kind === 'translation' ? '翻译' : ''), v: `${c.n} 次` })) },
    { ty: 'h', text: '被引用最多的作品' },
    { ty: 'list', items: ci.classics.map(cited) }
  ]) })

  // ---- 投票 ----
  const pk = argmax(cv)
  const avg = cv.reduce((a, b) => a + b, 0) / (cv.length || 1)
  const avgVoters = s.calendar.voters.reduce((a, b) => a + b, 0) / (s.calendar.voters.length || 1)
  const gapDays = new Set(Object.entries(s.calendar.notes).filter(([, n]) => n.includes('断档')).flatMap(([iso]) => [dayIndex(start, iso), dayIndex(start, iso) + 1]))
  let quiet = -1
  cv.forEach((v, i) => { if (!gapDays.has(i) && (quiet < 0 || v < (cv[quiet] ?? Infinity))) quiet = i })
  const topDays = [...(s.calendar.topDays || [])].sort((a, b) => a.day - b.day)
  Vote({ id: 'daily', title: '每日投票', lc: on(PAL.sky), open: { ty: 'blocks', bg: PAL.ink, fg: PAL.white, head: { k: '平均每天投出', v: fmtInt(avg), u: '票' }, blocks: [
    { ty: 'vline', values: cv, months: cv.flatMap((_, i) => { const [, m, d] = isoDay(start, i).split('-').map(Number); return d === 1 ? [{ k: m!, i }] : [] }), at: (topDays.length ? topDays.map(d => d.day) : [pk]).map(i => ({ i, label: `${md(isoDay(start, i))} · ${fmtInt(cv[i])} 票` })) },
    { ty: 'line', values: cv, peak: pk, marks: topDays.length ? topDays.map(d => d.day) : [pk], tag: `${dayLabel(start, pk)} · ${fmtInt(cv[pk])} 票`, labels: ['1 月', '4 月', '7 月', '10 月', '12 月'] }
  ] }, blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '平均每天投票的人', big: fmtInt(avgVoters), unit: '人' },
    quiet >= 0 && { ty: 'panel', lead: true, k: '投票最少的一天', v: md(isoDay(start, quiet)), note: `${fmtInt(cv[quiet])} 票`, bg: PAL.ink, fg: PAL.white },
    topDays.length > 0 && { ty: 'h', text: '投票最多的日子', note: '当天得票最多的作品' },
    topDays.length > 0 && { ty: 'vtl', items: topDays.map(d => ({ k: md(isoDay(start, d.day)), t: d.title, t2: d.sub, to: `/page/${d.wid}`, ...byline(d, `当天 ${d.n} 票`), v: `${fmtInt(d.votes)} 票`, c: PAL.sky })) }
  ]) })

  const ar = s.archive
  const old = ar.byYear.filter(y => y.year < 2026)
  const om = argmax(old.map(y => y.votes))
  Vote({ id: 'archive', title: '往年页面', bg: PAL.ink, fg: PAL.white, lc: on(PAL.orange), blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '投给往年页面的票', big: pct0(ar.oldShare), chip: `去年 ${pct0(ar.oldShare2025)}` },
    old.length > 0 && { ty: 'vbars', lead: true, ht: 200, items: old.map((y, i) => ({ v: y.votes, c: i === om ? PAL.ink : PAL.white })), tagAt: om, tag: `${old[om]!.year} 年的页面 · ${fmtWan(old[om]!.votes)} 票`, labels: old.map(y => ((y.year - old[0]!.year) % 3 === 0 ? String(y.year) : '')) },
    { ty: 'h', text: '2020 年以前的页面', note: '今年得票' },
    { ty: 'list', items: ar.evergreen.map((e, i) => ({ n: String(i + 1), ...refRow(e), v: `${fmtInt(e.votes)} 票` })) }
  ]) })

  Vote({ id: 'cohorts', title: '投票者', bg: PAL.navy, fg: PAL.white, blocks: [], open: { ty: 'sankey', bg: PAL.navy, fg: PAL.white, unit: '票', head: { k: '2025、2026 年加入的用户投出了', v: pct0(s.cohortRecentShare), u: '的票' }, heads: ['投票者的加入年份', '页面的发布年份'], flow: s.voteFlow,
    names: s.voteFlow.cols.map(c => c.map(k => k.replace(/^(\d{4})$/, '$1 年'))),
    colors: [['#7F8DB8', PAL.violet, PAL.green, PAL.sky, PAL.orange], Array.from({ length: 5 }, () => PAL.white)], facts: ex ? [
      { v: fmtInt(ex.voteSpread.half), u: '人', k: '投出了全站一半的票' },
      { v: fmtInt(ex.voteSpread.one), u: '人', k: '全年只投了 1 票' }
    ] : [] } })

  // ---- 社区 ----
  const nc = s.newcomers
  const fw = s.firstWorks
  const [stay25, stay26] = nc.flow.stay
  Soc({ id: 'newcomers', title: '新用户', lc: on(PAL.green), open: { ty: 'sankey', bg: PAL.white, fg: PAL.ink, unit: '人', head: { k: '今年加入的用户', v: fmtInt(nc.n), u: '位' }, heads: ['首次活动', '今年做过的', '活跃天数'], flow: nc.flow, names: nc.flow.cols,
    colors: [[PAL.sky, PAL.yellow, PAL.gray], [PAL.sky, PAL.green, PAL.yellow, PAL.orange, PAL.gray], Array.from({ length: 4 }, () => PAL.ink)] }, blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '加入一周后还有活动的新用户', big: pct0(stay26.rate), chip: `去年 ${pct0(stay25.rate)}` },
    { ty: 'h', lead: true, text: '新作者' },
    { ty: 'grid', lead: true, items: [
      { v: fmtInt(fw.debutAuthors), u: '位', k: '首次发表作品的作者' },
      { v: `第 ${fmtInt(nc.daysToWork)} 天`, k: '新用户发表首篇作品', d: '中位数' },
      { v: pct0(fw.rate), k: '首篇作品 30 天内被删除', d: `其他作品 ${pct0(fw.otherRate)}` },
      { v: fmtInt(fw.reposted), u: '篇', k: '删除后以同名重新发布' }
    ] },
    ex && { ty: 'h', text: '新用户的第一票投给了' },
    ex && { ty: 'list', items: ex.firstVotes.top.map((x, i) => ({ n: String(i + 1), ...refRow(x, x.down > x.votes / 2 ? `${fmtInt(x.votes)} 票里有 ${fmtInt(x.down)} 个 −1` : undefined), v: `${fmtInt(x.n)} 人` })) }
  ]) })

  const fo = s.forum
  const rows = [...fo.response].sort((a, b) => b.rate - a.rate)
  const hp = argmax(fo.hours)
  Soc({ id: 'forum', title: '讨论区', lc: on(PAL.sky), open: { ty: 'clock', bg: PAL.navy, fg: PAL.white, head: { k: '今年的发帖', v: fmtInt(t.posts[1]), u: '条', s: yoy(t.posts) }, hours: fo.hours, tag: `${hp} 点发帖最多，${fmtInt(fo.hours[hp])} 条` }, blocks: nn<A26Block>([
    { ty: 'h', lead: true, text: '草稿与批判区' },
    { ty: 'grid', lead: true, size: 'l', items: [
      { v: pct0(fo.critique.rate), k: '一周内得到回复的帖子' },
      { v: waitPhrase(fo.critique.waitH), k: '等待首条回复的时间', d: '中位数' }
    ] },
    ex && { ty: 'h', lead: true, text: '帖子最多的讨论串' },
    ex && { ty: 'list', lead: true, items: ex.threads.top.map((x, i) => ({ n: String(i + 1), t: x.title, s: `${fmtInt(x.people)} 人参与`, v: `${fmtInt(x.n)} 条` })) },
    rows.length > 0 && { ty: 'h', text: '各版块一周内回复率' },
    rows.length > 0 && { ty: 'gauges', items: rows.map(r => ({ k: shortSection(r.section), v: r.rate, label: pct0(r.rate), c: r.section.includes('草稿') ? PAL.ink : PAL.sky })) }
  ]) })

  // 评论关键词
  if (kw && kw.posts.wall.length) {
    const p = kw.posts
    const ys = p.top.byYear
    const last = ys.length - 1
    Soc({ id: 'kw-posts', title: '评论关键词', bg: PAL.green, lc: [PAL.ink, PAL.green], blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '今年的评论关键词', big: p.top.word, text: true, sub: `${fmtInt(p.top.people)} 人在 ${fmtInt(p.top.n)} 条评论里提到过。` },
      { ty: 'h', lead: true, text: `每千条评论中提到 ${p.top.word} 的条数` },
      { ty: 'vbars', lead: true, ht: 200, items: ys.map((y, i) => ({ v: y[1] * 1000, c: i === last ? PAL.green : PAL.white })), tagAt: last, tag: `${(ys[last]![1] * 1000).toFixed(1)} 条`, labels: ys.map(y => String(y[0])) },
      { ty: 'h', text: '年度关键词', note: '评论条数' },
      { ty: 'wall', items: p.wall.filter(w => w[0] !== p.top.word).slice(0, 26).map(([k, n]) => ({ k, n })) },
      { ty: 'h', text: '每月关键词' },
      { ty: 'vtl', items: p.months.map((m, i) => ({ k: `${i + 1}月`, t: m[0]?.[0] || '', s: m.slice(1, 4).map(w => w[0]).join('，') })).filter(r => r.t) },
      !!ex?.wholePosts.length && { ty: 'h', text: '最常见的短回帖', note: '条数' },
      !!ex?.wholePosts.length && { ty: 'says', items: ex.wholePosts.map(([k, n]) => ({ k, n })) },
      !!ex?.emoji.length && { ty: 'h', text: '最常用的表情', note: '条数' },
      !!ex?.emoji.length && { ty: 'wall', items: ex.emoji.map(([k, n]) => ({ k: `${k}\uFE0F`, n })), emoji: true } // FE0F：强制用彩色表情字形
    ]) })
  }

  return [{ id: 'cover', section: '封面', title: '2026 年度总结', bg: PAL.navy, fg: PAL.white, kind: 'cover', blocks: [] }, ...works, ...voting, ...people]
})

// ---------- 个人 ----------
const me = ref<A26User | null>(null)
const userLoading = ref(false)
const userError = ref<string | null>(null)
/** 登录了但今年没有任何记录 */
const noRecord = ref(false)
let lastWid = 0
const topThree = computed(() => (site.value?.topWorks.original || []).slice(0, 3).map((w, i) => ({ n: String(i + 1), t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w), v: signed(w.rating) })))
const myWid = computed(() => {
  const w = (authUser.value as any)?.linkedWikidotId
  return typeof w === 'number' ? w : null
})
const sinceLine = computed(() => {
  const u = me.value
  if (!u?.since) return ''
  if (u.since === 2026) return '今年加入。'
  return u.sinceApprox ? `${u.since} 年或更早加入。` : `${u.since} 年加入，今年是第 ${2026 - u.since + 1} 年。`
})

// "比 97% 的人多"：只在过半时说；99% 以上保留一位小数
const beatTxt = (x?: number) => (x == null || x < 0.5 ? '' : x >= 0.99 ? `${(Math.floor(x * 1000) / 10).toFixed(1)}%` : `${Math.floor(x * 100)}%`)

const mePages = computed<A26Page[]>(() => {
  const u = me.value
  const s = site.value
  if (!u || !s) return []
  const start = s.calendar.start
  const P = (o: Omit<A26Page, 'section' | 'bg' | 'fg'> & Partial<Pick<A26Page, 'bg' | 'fg'>>): A26Page => ({ section: '你', bg: PAL.white, fg: PAL.ink, ...o })
  const out: A26Page[] = []
  const ad = u.activeDays || 0
  const dist = s.userDist?.activeDays
  const a = u.author
  const ow = u.oldWorks

  const beat = dist && beatTxt(u.beatDays)
  const tiles = nn<A26Tile>([
    a && { k: '发表作品', v: fmtInt(a.works), u: '篇', s: a.works > a.live ? `${fmtInt(a.works - a.live)} 篇已删除` : undefined, bg: PAL.yellow, fg: PAL.ink, w: 3 },
    u.votes && { k: '投票', v: fmtInt(u.votes.n), u: '票', s: `+1 占 ${pct0(u.votes.up / (u.votes.n || 1))}`, bg: PAL.sky, fg: PAL.ink, w: 3 },
    u.forum && { k: '发帖', v: fmtInt(u.forum.posts), u: '帖', s: u.forum.threads ? `新开 ${fmtInt(u.forum.threads)} 帖` : undefined, bg: PAL.orange, fg: PAL.ink, w: 3 },
    u.edits && { k: '编辑', v: fmtInt(u.edits.n), u: '次', s: `${fmtInt(u.edits.pages)} 个页面`, bg: PAL.pink, fg: PAL.ink, w: 3 },
    u.since && { k: u.newcomer ? '加入网站' : u.sinceApprox ? '加入年份（或更早）' : '加入年份', v: u.newcomer ? md(u.newcomer.first) : String(u.since), bg: PAL.violet, fg: PAL.ink, w: 3 }
  ]).map((x, i, all) => (all.length <= 2 || (all.length % 2 && i === 0) ? { ...x, w: 6, mw: 2 } : x))
  const rows = tiles.length <= 2 ? Math.max(1, tiles.length) : Math.ceil(tiles.length / 2)
  out.push(P({ id: 'me-overview', title: '概览', bg: PAL.green, blocks: [], open: { ty: 'bento', bg: PAL.ink, fg: PAL.white, rows, tiles: [
    { av: u, k: `${u.name} 今年活跃`, v: fmtInt(ad), u: '天', s: beat ? `超过 ${beat} 的活跃用户` : dist ? `全站中位数 ${fmtInt(dist.p50)} 天` : undefined, bg: PAL.green, fg: PAL.ink, w: tiles.length ? 6 : 12, h: rows, mw: 2 },
    ...tiles
  ] } }))

  // 新用户：从加入到第一次发帖、发作品
  if (u.newcomer) {
    const n = u.newcomer
    const fv = n.firstVote
    const at = (days: number) => md(isoDay(n.first, days))
    const steps = nn([
      { d: 0, k: md(n.first), t: '加入网站', s: n.type ? FIRST_DID[n.type] : undefined, c: PAL.green },
      n.daysToPost != null && (n.daysToPost > 0 || n.type !== 'forum_post') && { d: n.daysToPost, k: at(n.daysToPost), t: '第一次发帖', s: n.daysToPost ? `加入后第 ${n.daysToPost} 天` : '加入当天', c: PAL.yellow },
      n.daysToWork != null && n.daysToWork >= 0 && (n.daysToWork > 0 || n.type !== 'attribution') && { d: n.daysToWork, k: at(n.daysToWork), t: '第一次发表作品', s: n.daysToWork ? `加入后第 ${n.daysToWork} 天` : '加入当天', c: PAL.orange }
    ]).sort((x, y) => x.d - y.d)
    out.push(P({ id: 'me-first', title: '加入', lc: [PAL.green, PAL.ink], blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '你加入网站的日子', big: md(n.first) },
      { ty: 'panel', lead: true, k: '今年加入的用户', v: fmtInt(s.newcomers.n), u: '位', bg: PAL.ink, fg: PAL.white },
      steps.length > 1 && { ty: 'vtl', items: steps },
      fv && { ty: 'h', text: fv.pages === 1 ? '你的第一票' : '你最早投票的作品', note: fv.top.some(x => x.same > 0) ? '第一票也投给它的新用户' : undefined },
      fv && { ty: 'list', items: fv.top.map(x => ({ n: '', ...refRow(x), v: x.same > 0 ? `另有 ${fmtInt(x.same)} 位` : '' })) }
    ]) }))
  }

  // 第一次投票的作品、多年 +1 的作者（新用户的第一票在“加入”页）
  const fst = u.newcomer ? undefined : u.first
  const loyal = u.loyal || []
  const l0 = loyal[0]
  if (fst || l0) {
    const w = fst?.top[0]
    const one = fst?.pages === 1
    const full = !l0 && fst?.top.length === 1 // 只有一篇作品时，右栏整栏就是它
    const from = Math.min(...loyal.flatMap(x => x.years.map(y => y[0])))
    const cols = l0 ? Array.from({ length: 2026 - from + 1 }, (_, i) => from + i) : []
    out.push(P({ id: 'me-first', title: fst ? '第一票' : '多年 +1 的作者', bg: full ? PAL.yellow : PAL.white, lc: [PAL.violet, PAL.ink], blocks: nn<A26Block>([
      fst
        ? { ty: 'hero', lead: true, label: fst.approx ? '你第一次投票不晚于' : '你第一次投票是在', big: String(fst.year), unit: '年', sub: one || fst.approx ? undefined : `第一天投了 ${fmtInt(fst.pages)} 票。` }
        : l0 && { ty: 'hero', lead: true, label: '你 +1 年份最多的作者', av: l0, big: l0.name, text: true, to: `/user/${l0.wid}`, sub: `${l0.years.length} 个年份里 +1 了 ${fmtInt(l0.n)} 篇作品。` },
      one && w && w.same > 0 && { ty: 'panel', lead: true, k: '第一票也投给它的人', v: fmtInt(w.same), u: '位', bg: PAL.ink, fg: PAL.white },
      w && { ty: 'poster', k: one ? '第一次投票的作品' : '第一天投票的作品', v: signed(w.rating), t: w.title, t2: w.sub, to: `/page/${w.wid}`, ...byline(w, `${w.year} 年发布`), img: pic(w.img), bg: PAL.yellow, fg: PAL.ink, full },
      !!fst && fst.top.length > 1 && { ty: 'list', items: fst.top.slice(1).map(x => ({ n: '', ...refRow(x), v: signed(x.rating) })) },
      !!l0 && { ty: 'h', text: '多年 +1 的作者', note: '每年 +1 的篇数' },
      !!l0 && { ty: 'years', cols, items: loyal.map(x => ({ p: x, cells: cols.map(y => x.years.find(q => q[0] === y)?.[1] || 0) })) }
    ]) }))
  }

  // 作品
  const d1 = u.dayOne
  const owRows = ow?.top.map((x, i) => ({ n: String(i + 1), t: x.title, to: `/page/${x.wid}`, s: `发布于 ${x.year} 年`, v: `${fmtInt(x.n)} 个` })) || []
  if (a) {
    const sup = a.supporters
    const tl = a.list || []
    out.push(P({ id: 'me-works', title: '作品', lc: [PAL.yellow, PAL.ink], blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '你今年发表了', big: fmtInt(a.works), unit: '篇作品', sub: a.live === a.works ? undefined : a.live === 0 ? (a.works > 1 ? '后来都删除了。' : '后来删除了。') : `其中 ${fmtInt(a.works - a.live)} 篇后来删除了。` },
      { ty: 'grid', lead: true, items: nn([
        a.top[0] && { v: signed(a.top[0].rating), k: '最高分' },
        sup > 0 && { v: fmtInt(sup), k: '给你投 +1 的人' },
        a.citedBy > 0 && { v: fmtInt(a.citedBy), u: '次', k: '被别人的新作链接' }
      ]) },
      tl.length > 0 && { ty: 'h', text: a.live > tl.length ? `分数最高的 ${tl.length} 篇` : '今年的作品' },
      tl.length > 0 && { ty: 'vtl', items: tl.map(w => ({ k: md(w.d), t: w.title, t2: w.sub, to: `/page/${w.wid}`, s: `${CAT_LONG[w.cat] || w.cat} · ${kindLabel(w.kind)}`, img: pic(w.img), v: signed(w.rating), c: CAT_COLORS[w.cat] })) },
      !!d1 && { ty: 'h', text: '发布当天就来 +1 的读者', note: `共 ${fmtInt(d1.works.length)} 篇作品` },
      !!d1 && { ty: 'came', works: d1.works, items: d1.readers.map(x => ({ p: x, hits: x.hits })) },
      ...wallBlocks(sup > 1 ? `给你投 +1 的 ${fmtInt(sup)} 人` : '给你投 +1 的人', a.wall, sup),
      ow && { ty: 'h', text: '往年作品今年收到的 +1', note: `共 ${fmtInt(ow.n)} 个` },
      ow && { ty: 'list', items: owRows.slice(0, 3) }
    ]) }))
  }
  const kwk = u.kw?.works
  const kwkItems = byCount(kwk?.items)
  const hasWorkWords = !!(kwk && kwkItems[0])
  if (kwk && kwkItems[0]) {
    const [k0, n0, d0] = kwkItems[0]
    const what = kwk.transl ? '翻译' : '原创'
    out.push(P({ id: 'me-kw-works', title: '作品关键词', bg: PAL.sky, lc: [PAL.ink, PAL.sky], blocks: [
      { ty: 'hero', lead: true, label: `你今年的${what}关键词`, big: k0, text: true, sub: d0 > 1 ? `在 ${fmtInt(d0)} 篇作品里出现了 ${fmtInt(n0)} 次。` : `在作品里出现了 ${fmtInt(n0)} 次。` },
      { ty: 'h', text: `${fmtInt(kwk.n)} 篇${what}里的词`, note: '出现次数' },
      { ty: 'wall', items: kwkItems.map(([k, n]) => ({ k, n })) }
    ] }))
  } else if (ow && !a) {
    // 今年没有新作的老作者：看往年的作品
    out.push(P({ id: 'me-old-works', title: '往年的作品', lc: [PAL.sky, PAL.ink], blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '你往年的作品今年收到', big: fmtInt(ow.n), unit: '个 +1' },
      { ty: 'h', text: ow.pages > 1 ? '今年收到 +1 最多的作品' : '收到 +1 的作品' },
      { ty: 'list', items: owRows },
      ...wallBlocks(ow.people > 1 ? `投 +1 的 ${fmtInt(ow.people)} 人` : '投 +1 的人', ow.wall, ow.people)
    ]) }))
  }

  // 投票
  if (u.votes) {
    const v = u.votes
    const eras = [...(v.eras || [])].reverse().filter(e => e[1] > 0)
    const eraSum = eras.reduce((x, e) => x + e[1], 0) || 1
    out.push(P({ id: 'me-votes', title: '投票', lc: [PAL.sky, PAL.ink], blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '你投了', big: fmtInt(v.n), unit: '票', sub: v.down && v.up ? `+1 有 ${fmtInt(v.up)} 票，−1 有 ${fmtInt(v.down)} 票。` : v.up ? '全部是 +1。' : v.down ? '全部是 −1。' : undefined },
      v.n <= 19 && (v.n <= 12 || !v.cats?.length) && { ty: 'tokens', lead: !!v.cats?.length, items: [
        ...Array.from({ length: v.up }, () => ({ t: '+1', s: '', bg: v.cats?.length ? PAL.white : PAL.sky, fg: PAL.ink })),
        ...Array.from({ length: v.down }, () => ({ t: '−1', s: '', bg: PAL.ink, fg: PAL.white }))
      ] },
      v.oldest && { ty: 'panel', lead: true, k: '投过的最早的作品', v: String(v.oldest.year), u: '年', note: `${v.oldest.title}${v.oldest.authors.length ? ` · ${v.oldest.authors.map(x => x.name).join('、')}` : ''}`, to: `/page/${v.oldest.wid}`, bg: PAL.ink, fg: PAL.white },
      !!u.read?.early?.length && { ty: 'h', text: '发布当天就 +1 的作品', note: '现在的分数' },
      !!u.read?.early?.length && { ty: 'list', items: u.read.early.map(x => ({ n: '', ...refRow(x, ''), v: signed(x.rating) })) },
      v.oldShare != null && { ty: 'grid', lead: true, items: nn([{ v: pct0(v.oldShare), k: '投给往年页面' }, v.siteOldMedian != null && { v: pct0(v.siteOldMedian), k: '全站中位数' }]) },
      v.cats?.length && { ty: 'h', text: '投给各类作品的 +1' },
      v.cats?.length && { ty: 'pie', items: v.cats.map(([k, n]) => ({ k: USER_CAT_SHORT[k] || k, v: n, label: fmtInt(n), c: USER_CAT_C[k] || PAL.gray })) },
      eras.length > 0 && { ty: 'h', text: '页面的发布年份' },
      eras.length > 0 && { ty: 'rings', items: eras.map(([k, n], i) => ({ k: /^\d{4}$/.test(k) ? `${k} 年` : k.replace(' 及以前', ' 年及以前'), v: n / eraSum, label: pct0(n / eraSum), c: SPECTRUM[i] || PAL.gray })) }
    ]) }))
  }

  // 阅读：投过票的作品字数，和这些作品里的词
  const kr = u.kw?.reads
  const krItems = byCount(kr?.items)
  const rd = u.read
  if (rd && (rd.han >= 1e4 || krItems[0])) {
    const han = rd.han >= 1e5 ? { v: wan(rd.han), u: '万字' } : rd.han >= 1e4 ? { v: (rd.han / 1e4).toFixed(1), u: '万字' } : { v: fmtInt(rd.han), u: '字' }
    const w0 = krItems[0]
    out.push(P({ id: 'me-kw-reads', title: '阅读', bg: PAL.violet, lc: w0 ? [PAL.ink, PAL.violet] : undefined,
      blocks: w0 && kr ? nn<A26Block>([
        { ty: 'hero', lead: true, label: '你的阅读关键词', big: w0[0], text: true, sub: w0[2] > 1 ? `在你投过票的 ${fmtInt(w0[2])} 篇作品里出现了 ${fmtInt(w0[1])} 次。` : `在你投过票的作品里出现了 ${fmtInt(w0[1])} 次。` },
        { ty: 'panel', lead: true, k: `投过票的 ${fmtInt(rd.n)} 篇作品`, ...han, bg: PAL.orange, fg: PAL.ink },
        { ty: 'h', text: `你投过票的 ${fmtInt(kr.n)} 篇作品里的词`, note: '出现次数' },
        { ty: 'shelf', items: krItems.map(([k, n]) => ({ k, n })) }
      ]) : [{ ty: 'hero', lead: true, label: `你投过票的 ${fmtInt(rd.n)} 篇作品`, big: han.v, unit: han.u }] }))
  }

  // 同好：投票最像的人、你常 +1 的作者、常 +1 你的人
  const twin = u.votes?.twin
  const favs = u.votes?.favAuthors || []
  const fans = a?.fans || []
  if (twin || favs.length || fans.length) {
    const ties = (x: A26Tie[], from = 0) => x.slice(from).map((y, i) => ({ n: String(i + 1 + from), t: y.name, av: y, to: `/user/${y.wid}`, v: `${y.n} 篇` }))
    const head: A26Block = twin
      ? { ty: 'hero', lead: true, label: '投票最像你的人', av: twin, big: twin.name, text: true, to: `/user/${twin.wid}`, sub: `你们都 +1 过的作品有 ${fmtInt(twin.n)} 篇。` }
      : favs[0]
        ? { ty: 'hero', lead: true, label: '你 +1 最多的作者', av: favs[0], big: favs[0].name, text: true, to: `/user/${favs[0].wid}`, sub: `今年 +1 了 ${fmtInt(favs[0].n)} 篇作品。` }
        : { ty: 'hero', lead: true, label: '给你 +1 最多的人', av: fans[0], big: fans[0]!.name, text: true, to: `/user/${fans[0]!.wid}`, sub: `今年 +1 了你的 ${fmtInt(fans[0]!.n)} 篇作品。` }
    const cells = nn([
      favs.length > (twin ? 0 : 1) && { text: twin ? '你 +1 最多的作者' : '你还常 +1 的作者', items: ties(favs, twin ? 0 : 1) },
      fans.length > (twin || favs.length ? 0 : 1) && { text: twin || favs.length ? '给你 +1 最多的人' : '还常给你 +1 的人', items: ties(fans, twin || favs.length ? 0 : 1) }
    ])
    out.push(P({ id: 'me-people', title: '同好', lc: [PAL.pink, PAL.ink], blocks: nn<A26Block>([head, cells.length > 0 && { ty: 'duo', cells }]) }))
  }

  if (u.forum) {
    const f = u.forum
    const hrs = s.forum.hours
    out.push(P({ id: 'me-forum', title: '讨论区', lc: [PAL.orange, PAL.ink], blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '你在讨论区发了', big: fmtInt(f.posts), unit: '帖' },
      { ty: 'grid', lead: true, items: nn([
        f.threads > 0 && { v: fmtInt(f.threads), k: '新开的帖' },
        f.replies > 0 && { v: fmtInt(f.replies), u: '次', k: '被回复' },
        f.firstResp > 0 && { v: fmtInt(f.firstResp), u: '次', k: '抢到首个回帖' },
        { v: shortSection(f.topCat), k: '最常去的版块', d: `占 ${pct0(f.topCatShare)}` }
      ]) },
      { ty: 'h', text: `你最常在${hourPhrase(f.peakHour)}发帖` },
      { ty: 'vbars', items: hrs.map((n, i) => ({ v: n, c: i === f.peakHour ? PAL.ink : PAL.yellow })), tagAt: f.peakHour, tag: `全站此时 ${fmtInt(hrs[f.peakHour])} 条`, labels: hrs.map((_, i) => (i === 0 ? '0 点' : [6, 12, 18, 23].includes(i) ? String(i) : '')) },
      f.talk?.length && { ty: 'h', text: '你回复最多的人' },
      f.talk?.length && { ty: 'list', items: f.talk.map((x, i) => ({ n: String(i + 1), t: x.name, av: x, to: `/user/${x.wid}`, v: `${fmtInt(x.n)} 次` })) }
    ]) }))
  }

  const kpItems = byCount(u.kw?.posts?.items)
  if (kpItems[0]) {
    out.push(P({ id: 'me-kw-posts', title: '评论关键词', bg: PAL.yellow, lc: [PAL.ink, PAL.yellow], blocks: [
      { ty: 'hero', lead: true, label: '你的评论关键词', big: kpItems[0][0], text: true, sub: `今年有 ${fmtInt(kpItems[0][1])} 条评论提到。` },
      { ty: 'h', text: '评论里的词', note: '评论条数' },
      { ty: 'says', items: kpItems.map(([k, n]) => ({ k, n })) }
    ] }))
  }

  if (u.edits) {
    const e = u.edits
    const k = Math.max(1, Math.ceil(e.pages / 360))
    const mark = e.maint ? `${fmtInt(e.maint)} 个是别人的作品` : undefined
    out.push(P({ id: 'me-edits', title: '编辑', lc: [PAL.green, PAL.ink], blocks: [
      { ty: 'hero', lead: true, label: '你编辑了', big: fmtInt(e.n), unit: '次', sub: `涉及 ${fmtInt(e.pages)} 个页面${mark ? `，其中 ${mark}` : ''}。`, mark, markBg: PAL.orange },
      { ty: 'h', text: '编辑过的页面' },
      { ty: 'dots', px: e.pages <= 60 ? 22 : e.pages <= 240 ? 14 : 10, items: Array.from({ length: Math.ceil(e.pages / k) }, (_, i) => (i < Math.round(e.maint / k) ? PAL.orange : PAL.ink)) }
    ] }))
  }

  if (u.cal?.length) {
    const days = new Array(s.calendar.votes.length).fill(0) as number[]
    for (const [d, n] of u.cal) if (d >= 0 && d < days.length) days[d] = n
    const monthOf = (d: number) => Number(isoDay(start, d).slice(5, 7))
    const perMonth = new Array<number>(12).fill(0)
    for (const [d] of u.cal) perMonth[monthOf(d) - 1] = (perMonth[monthOf(d) - 1] ?? 0) + 1
    const months = perMonth.filter(Boolean).length
    const busiest = u.peak && u.peak.n > 1 ? u.peak : null // 每天都只有 1 次时没有“最多的一天”
    out.push(P({ id: 'me-days', title: '每日活动', lc: [PAL.yellow, PAL.ink], blocks: nn<A26Block>([
      (u.streak || 0) > 1
        ? { ty: 'hero', lead: true, label: '最长连续活跃', big: fmtInt(u.streak), unit: '天' }
        : { ty: 'hero', lead: true, label: '今年活跃', big: fmtInt(ad), unit: '天' },
      { ty: 'grid', lead: true, cols: 2, wcols: 3, items: nn([
        busiest && { v: md(isoDay(start, busiest.day)), k: '最忙的一天', d: `${busiest.n} 次`, dot: PAL.orange },
        months > 1 && { v: String(months), u: '个月', k: '活跃的月份' },
        (u.reencounter || 0) > 0 && { v: fmtInt(u.reencounter), u: '个', k: '隔月重访的页面' }
      ]) },
      u.back && { ty: 'panel', lead: true, k: '距离上次活动', v: String(Number((u.back.days / 365.25).toFixed(1))), u: '年', note: `上次是 ${u.back.last.slice(0, 4)} 年 ${dayLabel(u.back.last, 0)}`, bg: PAL.orange, fg: PAL.ink },
      { ty: 'h', text: '每天的活动' },
      { ty: 'cal', days, start, hi: busiest?.day ?? -1, color: PAL.orange }
    ]) }))
  }

  // 没有作品可看的人留一页空白词位，放在最后
  if (!hasWorkWords && !(ow && !a)) {
    out.push(P({ id: 'me-kw-works', title: '作品关键词', bg: PAL.sky, lc: [PAL.ink, PAL.sky], blocks: [
      { ty: 'hero', lead: true, label: '你今年的作品关键词', big: '暂无', text: true, sub: a?.live ? '作品里的文字太少，提不出关键词。' : a ? '今年发表的作品已经删除了。' : '今年没有发表作品。' },
      { ty: 'blanks' }
    ] }))
  }

  return out
})

const pages = computed<A26Page[]>(() => {
  if (!site.value) return [{ id: 'error', section: '提示', title: '暂不可用', bg: PAL.navy, fg: PAL.white, blocks: [] }]
  return [
    ...sitePages.value,
    { id: 'you', section: '你', title: '2026', bg: PAL.orange, fg: PAL.ink, kind: 'banner', blocks: [] },
    ...mePages.value,
    { id: 'end', section: '结尾', title: '明年见', bg: PAL.navy, fg: PAL.white, kind: 'end', blocks: [] }
  ]
})

const summary = computed(() => {
  const s = site.value
  if (!s) return []
  return [
    { k: '发布作品', v: fmtInt(liveTotal.value), bg: PAL.green },
    { k: '投票', v: fmtWan(s.totals.votes[1]), bg: PAL.sky },
    { k: '新用户', v: fmtInt(s.newcomers.n), bg: PAL.yellow },
    { k: '发帖', v: fmtWan(s.totals.posts[1]), bg: PAL.orange }
  ]
})

// ---------- 分享图 ----------
/** 分享图上的二维码和地址：扫码的人在 Wikidot 上登录后，看到的是自己的总结 */
const WIKI_PAGE = 'http://scp-wiki-cn.wikidot.com/scpper-2026'
const shareOpen = ref(false)
const shareBtn = ref<HTMLElement | null>(null)
const shareClose = ref<HTMLElement | null>(null)
watch(shareOpen, async (v) => { await nextTick(); (v ? shareClose : shareBtn).value?.focus({ preventScroll: true }) })
const cards = computed(() => (me.value ? annual2026Cards(me.value) : []))
const myLink = computed(() => (me.value && import.meta.client ? `${window.location.origin}/annual2026?u=${me.value.wid}` : ''))
/** 在哪一页点“分享”，就先给哪一张 */
const cardFor: Record<string, A26CardKey> = { 'me-works': 'works', 'me-old-works': 'works', 'me-kw-works': 'word', 'me-kw-posts': 'word', 'me-votes': 'read', 'me-kw-reads': 'read', 'me-people': 'people' }

/** 头像和配图都与页面同源，画进 canvas 后仍能导出；取不到就不画 */
async function loadImage(src: string) {
  const img = new Image()
  img.src = src
  const ok = await Promise.race([img.decode().then(() => true, () => false), new Promise<boolean>(res => setTimeout(res, 4000, false))])
  return ok ? img : null
}
/** 每张只画一次，换人时重来 */
const makeCard = computed(() => {
  const u = me.value
  const s = site.value
  const done = new Map<A26CardKey, Promise<Blob | null>>()
  return (key: A26CardKey) => {
    if (!u || !s) return Promise.resolve(null)
    if (!done.has(key)) {
      const days = new Array<number>(s.calendar.votes.length).fill(0)
      for (const [d, n] of u.cal || []) if (d >= 0 && d < days.length) days[d] = n
      done.set(key, annual2026Card(key, u, {
        days,
        rankN: s.rankN || {},
        originals: s.composition.reduce((x, c) => x + c.orig, 0),
        url: WIKI_PAGE,
        avatar: wid => (wid ? loadImage(`/api/avatar/${wid}`) : Promise.resolve(null)),
        picture: asset => loadImage(resolveAssetUrl(`/page-images/${asset}`, bffBase))
      }))
    }
    return done.get(key)!
  }
})

/**
 * 桌面：开场图和左栏比屏幕高时，整体缩到正好一屏。
 * 用 transform 不用 zoom：各浏览器在 zoom 里换算鼠标坐标的方式不同，悬停提示会错位。
 * 缩到 FIT_MIN 还放不下的左栏，先跟着页面滚到底再固定，否则下半截一直看不到。
 */
const FIT_MIN = 0.62
const FIT_SEL = '.op:not(.o-contests), .split .pg-lead-in'
let fitRo: ResizeObserver | null = null
let fitRaf = 0
function fit(el: HTMLElement) {
  delete el.dataset.fit
  el.style.removeProperty('--st')
  if (!window.matchMedia('(min-width: 960px)').matches) return
  const H = window.innerHeight
  const h = el.offsetHeight
  if (h <= H + 1) return
  const set = (k: string, v: number, u = 'px') => el.style.setProperty(k, `${Number(v.toFixed(4))}${u}`)
  const open = el.classList.contains('op')
  // 开场图顶部要让开页眉，这一段不跟着缩
  const pad = open ? Number.parseFloat(getComputedStyle(el).paddingTop) : 0
  const w = el.offsetWidth
  const mx = Math.max(56, (window.innerWidth - 1280) / 2 + 56)
  let z = Math.max(FIT_MIN, (H - pad) / (h - pad))
  let full = h
  // 缩完再量一次：Safari 改宽度后图形高度会和原来差十几像素，还高就再收一点
  for (let i = 0; i < 2; i++) {
    set('--z', z, '')
    if (open) {
      set('--zp', pad / z)
      set('--zx', (w / z - (w - 2 * mx)) / 2) // 内容宽度不变，两侧留白补足，底色仍然铺满
    }
    el.dataset.fit = ''
    full = el.offsetHeight
    if (i || full * z <= H + 1 || z === FIT_MIN) break
    z = Math.max(FIT_MIN, (H - pad) / (full - pad / z))
  }
  set('--zb', full * (z - 1))
  if (!open) set('--st', Math.min(0, H - full * z))
}
const fitEls = () => Array.from(deckRef.value?.querySelectorAll<HTMLElement>(FIT_SEL) || [])
/** 布局要变之前记下读者眼前的元素，变完放回原位（旧版 Safari 没有滚动锚定）。横坐标取偏右，避开吸顶的左栏 */
function holdPlace() {
  const deck = deckRef.value
  if (!deck || deck.scrollTop < 1) return () => {}
  const el = document.elementFromPoint(window.innerWidth * 0.75, window.innerHeight * 0.4)
  if (!el || el === deck || !deck.contains(el)) return () => {}
  const marks = [el, el.closest('[data-slide]')].map(e => ({ e, y: e?.getBoundingClientRect().top || 0 }))
  return () => {
    const m = marks.find(x => x.e?.isConnected) // 内容整块换掉时（结尾页），按所在的那一页对齐
    const d = m ? m.e!.getBoundingClientRect().top - m.y : 0
    if (Math.abs(d) > 1) deck.scrollTop += d
  }
}
function fitMany(els: HTMLElement[]) {
  const back = holdPlace()
  els.forEach(fit)
  back()
}
const fitAll = () => fitMany(fitEls())
function onFitResize() { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(fitAll) }
async function watchFit() {
  await nextTick()
  fitRo?.disconnect()
  fitRo = new ResizeObserver(es => requestAnimationFrame(() => fitMany(es.map(e => e.target as HTMLElement))))
  fitEls().forEach(el => fitRo!.observe(el))
}
watch([me, () => !!site.value], () => { if (import.meta.client) watchFit() })
onMounted(() => { watchFit(); window.addEventListener('resize', onFitResize, { passive: true }) })
onBeforeUnmount(() => { fitRo?.disconnect(); cancelAnimationFrame(fitRaf); window.removeEventListener('resize', onFitResize) })

// ---------- 翻页与定位 ----------
// 读者动过就不再按 # 定位。慢设备上读者会比页面脚本先动，所以放在页面开头就开始听
const MOVE_EV = ['wheel', 'touchmove', 'keydown', 'pointerdown']
const onMove = () => { (window as any).__a26Moved = 1 }
useHead({ script: [{ key: 'a26-moved', innerHTML: `${JSON.stringify(MOVE_EV)}.forEach(function(e){addEventListener(e,function(){window.__a26Moved=1},{once:true,passive:true,capture:true})})` }] })
onMounted(() => MOVE_EV.forEach(e => window.addEventListener(e, onMove, { passive: true, capture: true })))
onBeforeUnmount(() => MOVE_EV.forEach(e => window.removeEventListener(e, onMove, { capture: true })))
const deckRef = ref<HTMLElement | null>(null)
const active = ref(0)
const indexOpen = ref(false)
const idxBtn = ref<HTMLElement | null>(null)
const idxClose = ref<HTMLElement | null>(null)
watch(indexOpen, async (v) => { await nextTick(); (v ? idxClose : idxBtn).value?.focus({ preventScroll: true }) })
const cur = computed(() => pages.value[active.value] || pages.value[0]!)
/** 页眉跟着它下面的颜色走：左右两栏颜色不同时，cut 是分界的横坐标 */
const tone = ref({ l: [PAL.navy, PAL.white], r: [PAL.navy, PAL.white], cut: 0 } as { l: string[]; r: string[]; cut: number })
function syncTone(slide?: HTMLElement) {
  if (!slide) return
  const w = window.innerWidth
  const hit = [slide, ...slide.querySelectorAll<HTMLElement>('[data-tone]')].map(el => ({ el, b: el.getBoundingClientRect() })).filter(x => x.b.top <= 24 && x.b.bottom > 24)
  const at = (x: number) => hit.filter(h => h.b.left <= x && h.b.right >= x).pop()
  const l = at(4)
  const r = at(w - 24)
  if (!l || !r) return
  const cut = l === r ? w : l.b.right
  const next = { l: l.el.dataset.tone!.split('|'), r: r.el.dataset.tone!.split('|'), cut }
  if (JSON.stringify(next) !== JSON.stringify(tone.value)) tone.value = next
}
let raf = 0

// 当前页 = 顶边已经越过页眉中线的最后一页。
// 不用 IntersectionObserver：页面首尾相接，上一页的底边贴着视口顶部时也会被报为"相交"，往回翻会多跳一页。
function syncActive() {
  raf = 0
  const top = (deckRef.value?.scrollTop || 0) + 24
  let k = 0
  const slides = deckRef.value?.querySelectorAll<HTMLElement>('[data-slide]')
  slides?.forEach((el, i) => { if (el.offsetTop <= top) k = i })
  active.value = k
  syncTone(slides?.[k])
}
function onScroll() { if (!raf) raf = requestAnimationFrame(syncActive) }

function go(i: number) {
  const deck = deckRef.value
  const p = pages.value[Math.max(0, Math.min(pages.value.length - 1, i))]
  const el = p && document.getElementById(p.id)
  if (!deck || !el) return
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  deck.scrollTo({ top: el.offsetTop, behavior: smooth ? 'smooth' : 'auto' })
}
function goId(id: string) {
  const i = pages.value.findIndex(p => p.id === id)
  if (i >= 0) go(i)
}

let userSeq = 0
async function loadUser(wid: number) {
  const seq = ++userSeq
  lastWid = wid
  userLoading.value = true
  userError.value = null
  try {
    const data = await ($bff as any)(`/annual-summary/2026/users/${wid}.json`, { query: { v: site.value?.build || site.value?.asOf } }) as A26User
    if (seq !== userSeq) return
    const back = holdPlace()
    me.value = data
    noRecord.value = false
    await nextTick()
    back() // 个人页插在结尾页前面
    const url = new URL(window.location.href)
    url.searchParams.set('u', String(wid))
    window.history.replaceState(window.history.state, '', url.toString())
  } catch (e: any) {
    if (seq !== userSeq) return
    me.value = null
    noRecord.value = (e?.response?.status ?? e?.statusCode) === 404
    if (!noRecord.value) userError.value = '加载失败，请稍后再试。'
  } finally {
    if (seq === userSeq) {
      userLoading.value = false
      await nextTick()
      syncActive()
    }
  }
}

// 嵌在 Wikidot 的 iframe 里时剪贴板接口会被浏览器拒绝，退回选中文字再复制的老办法
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const back = document.activeElement as HTMLElement | null
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.append(el)
    el.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    el.remove()
    back?.focus({ preventScroll: true })
    return ok
  }
}

// ← → 翻页；上下键和空格留给页内滚动
function onKey(ev: KeyboardEvent) {
  if (indexOpen.value || shareOpen.value) {
    if (ev.key === 'Escape') indexOpen.value = shareOpen.value = false
    return
  }
  if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return
  if ((ev.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable]')) return
  if (ev.key === 'ArrowRight') { ev.preventDefault(); go(active.value + 1) }
  else if (ev.key === 'ArrowLeft') { ev.preventDefault(); go(active.value - 1) }
}

watch(active, (i) => {
  const p = pages.value[i]
  if (!p || !import.meta.client) return
  const url = new URL(window.location.href)
  url.hash = i === 0 ? '' : p.id
  window.history.replaceState(window.history.state, '', url.toString())
})
// 登录信息比页面晚到时补一次
watch(myWid, (w) => { if (import.meta.client && w && !lastWid && !new URL(window.location.href).searchParams.get('u')) loadUser(w) })
watch(() => pages.value.map(p => p.id).join(','), async () => { await nextTick(); syncActive() })

onMounted(async () => {
  await nextTick()
  syncActive()
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', onScroll)
  deckRef.value?.focus({ preventScroll: true }) // 让上下键、空格直接滚动页面
  const u = new URL(window.location.href).searchParams.get('u')
  const hash = window.location.hash.slice(1)
  const moved = () => !!(window as any).__a26Moved
  const jump = () => {
    const el = hash && document.getElementById(hash)
    if (el && deckRef.value && !moved()) deckRef.value.scrollTop = el.offsetTop
  }
  fitAll() // 先定好各页高度再定位
  jump()
  if (u && /^\d+$/.test(u)) await loadUser(Number(u)) // 嵌在 Wikidot 里时由 ListUsers 填进来
  else if (myWid.value) await loadUser(myWid.value) // 直接打开时用 SCPPER 账号绑定的 Wikidot 用户
  else fetchCurrentUser().catch(() => {}) // 这一页没有公共页眉，登录信息要自己取；取到后由上面的 watch 加载
  // 个人页要等数据到了才有，再定位一次
  await nextTick()
  jump()
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onScroll) })
</script>

<style>
@import '~/assets/annual2026/display-ext.css';

@font-face {
  font-family: 'A26 Inter';
  src: url('~/assets/annual2026/inter-latin-wght.woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}

@font-face {
  font-family: 'A26 Display';
  src: url('~/assets/annual2026/noto-sans-sc-black-subset.woff2') format('woff2');
  font-weight: 900;
  font-style: normal;
  font-display: swap;
}

.a26 {
  --a26-sans: 'Noto Sans SC', 'Noto Sans CJK SC', 'Source Han Sans SC', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', system-ui, sans-serif;
  --a26-disp: 'A26 Display', var(--a26-sans);
  --a26-num: 'A26 Inter', 'Inter', var(--a26-disp);
  --a26-ease: cubic-bezier(.2, .8, .2, 1);
  position: fixed; inset: 0; z-index: 0;
  background: var(--cur-bg); color: var(--cur-fg);
  font-family: var(--a26-sans);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
.a26 .num { font-family: var(--a26-num); }
.a26 button { font-family: inherit; }

/* 页眉：颜色跟随当前页；不做跨页进度条 */
.a26-hd { position: fixed; z-index: 20; top: 0; left: 0; right: 0; height: 46px; padding: 0 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  background: linear-gradient(90deg, var(--l) var(--cut), var(--r) var(--cut)); color: var(--rf); font-size: 12px; font-weight: 700; }
.a26-hd-t { color: var(--lf);  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.a26-hd-idx { display: flex; align-items: center; gap: 8px; padding: 6px 12px; margin-right: -12px; border: 0; border-radius: 999px; background: none; color: inherit; font-size: inherit; font-weight: 800; cursor: pointer; }
.a26-hd-r { display: flex; align-items: center; gap: 18px; }
.a26-hd-idx.on { border: 2px solid currentColor; padding: 3px 14px; margin-right: 0; }
.a26-hd-idx .num { opacity: .65; font-weight: 700; }
.a26-hd-idx:hover { background: color-mix(in srgb, currentColor 12%, transparent); }

/* 不用 scroll-snap：多数页比屏幕高，滑到页底再往下时会被吸回去 */
.a26-deck { outline: none; position: absolute; inset: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; }
.a26-pg { position: relative; box-sizing: border-box; min-height: 100svh; padding: 76px 0 80px; background: var(--bg); color: var(--fg); overflow-x: clip; }
.a26-pg.opened, .a26-pg.split { padding: 0; }
.pg-in { --gut: 20px; }
.pg-main { margin-top: 40px; }
/* 大号文字按这一栏的宽度定字号 */
.pg-lead-in, .bn-body { container-type: inline-size; }
/* 开场图后面的数据部分 */
.opened > .pg-in { padding-top: 56px; padding-bottom: 72px; }
/* 两栏两种底色 */
.split > .pg-in { padding: 0; }
.split .pg-lead { padding: 70px 0 48px; }
.split .pg-main { margin: 0; padding: 44px 0 72px; }
.split.opened .pg-lead { padding-top: 56px; }

/* 按钮 */
.a26 .pill { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 54px; padding: 0 26px; border-radius: 999px; font-size: 16px; font-weight: 900; text-decoration: none; cursor: pointer; transition: transform .2s var(--a26-ease), background-color .2s; }
.a26 .pill:active { transform: scale(.97); }
.a26 .pill:disabled { opacity: .6; cursor: progress; }
.a26 .pill.solid { border: 0; background: #fff; color: #1b2440; }
.a26 .pill.line { border: 2px solid currentColor; background: transparent; color: inherit; font-weight: 700; }
.a26 .pill.ink { border: 0; background: #0e0e0e; color: #fff; }
.a26 .txtbtn { height: 44px; border: 0; background: transparent; color: inherit; font-size: 14px; font-weight: 700; cursor: pointer; text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px; }

/* 封面 */
.a26-pg.k-cover { display: flex; }
.cv { flex: 1; display: flex; flex-direction: column; padding: 0 24px; }
.cv-k { margin: 0; font-family: var(--a26-disp); font-size: 18px; font-weight: 900; }
.cv-year { margin: 0; display: flex; font-weight: 900; font-size: clamp(110px, 36.5vw, 150px); line-height: .95; letter-spacing: -.06em; }
.cv-year span { display: inline-block; animation: a26-digit .9s var(--a26-ease) both; animation-delay: calc(var(--i) * 80ms + 60ms); }
@keyframes a26-digit { from { opacity: 0; transform: translateY(.3em); } to { opacity: 1; transform: none; } }
.cv-sub { margin: 4px 0 0; font-family: var(--a26-disp); font-size: 34px; font-weight: 900; animation: a26-up .7s var(--a26-ease) .4s both; }
.cv-waffle { margin: auto 0 0; padding-top: 28px; }
.wf { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 3px; }
.wf i { aspect-ratio: 1; border-radius: 2px; animation: a26-tile .5s var(--a26-ease) both; animation-delay: calc(var(--i) * 3ms + 450ms); }
@keyframes a26-tile { from { opacity: 0; transform: scale(.2); } to { opacity: 1; transform: none; } }
@keyframes a26-up { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }

/* 横幅：个人部分入口 */
.a26-pg.k-banner { display: flex; flex-direction: column; }
.bn { flex: 1; display: flex; flex-direction: column; }
.bn-ribbon { position: relative; height: 280px; margin-top: 40px; color: #fff; animation: a26-ribbon linear both; animation-timeline: view(); animation-range: entry 20% cover 45%; }
.bn-ribbon svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; fill: #0e0e0e; }
.bn-ribbon span { position: absolute; left: 0; right: 0; top: 52%; text-align: center; font-family: var(--a26-disp); font-size: 36px; font-weight: 900; transform: translateY(-50%) rotate(-6deg); white-space: nowrap; }
@keyframes a26-ribbon { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
.bn-body { padding: 24px 24px 0; display: grid; gap: 16px; justify-items: start; }
.bn-name { margin: 0; font-family: var(--a26-disp); font-size: 34px; font-weight: 900; line-height: 1.15; overflow-wrap: anywhere; }
.bn-sub { margin: 0; font-size: 17px; font-weight: 700; line-height: 1.7; }
.bn-list { --gut: 0px; width: min(560px, 100%); margin-top: 12px; }

/* 结尾 */
.fin { padding: 24px 20px 0; max-width: 760px; margin: 0 auto; }
.end-t { margin: 0; font-family: var(--a26-disp); font-size: 46px; font-weight: 900; line-height: 1.15; }
.end-cards { margin-top: 28px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.end-cards > div { color: #0e0e0e; border-radius: 18px; padding: 16px; }
.end-cards .k { font-size: 12px; font-weight: 700; }
.end-cards .v { margin-top: 2px; font-weight: 900; font-size: 28px; }
.end-actions { margin-top: 32px; display: flex; flex-direction: column; gap: 6px; }
.a26 .pill.off { opacity: .5; pointer-events: none; }
.a26 a.txtbtn { display: inline-flex; align-items: center; justify-content: center; }
.end-note { margin-top: 28px; border-top: 2px solid rgba(255, 255, 255, .4); padding-top: 14px; font-size: 12px; line-height: 1.8; opacity: .8; }
.end-note p { margin: 0; }
.end-note summary { font-size: 13px; font-weight: 900; cursor: pointer; }
.end-note[open] summary { margin-bottom: 6px; }

/* 目录 */
.a26-ix { position: fixed; z-index: 40; inset: 0; background: #1b2440; color: #fff; overflow-y: auto; }
.a26-ix-in { max-width: 1100px; margin: 0 auto; padding: 0 20px 40px; }
.a26-ix-head { position: sticky; top: 0; height: 56px; display: flex; align-items: center; justify-content: space-between; background: #1b2440; font-family: var(--a26-disp); font-size: 19px; font-weight: 900; }
.a26-ix-head button { border: 2px solid #fff; border-radius: 999px; background: none; color: #fff; height: 36px; padding: 0 16px; font-size: 13px; font-weight: 800; cursor: pointer; }
.a26-ix-list { list-style: none; margin: 8px 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); column-gap: 32px; }
.a26-ix-list button { width: 100%; display: grid; grid-template-columns: 18px 30px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 12px 0; border: 0; border-bottom: 2px solid rgba(255, 255, 255, .22); background: none; color: inherit; text-align: left; cursor: pointer; }
.a26-ix-list i { width: 18px; height: 18px; border-radius: 5px; box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, .5); }
.a26-ix-list .n { font-weight: 900; font-size: 15px; opacity: .6; }
.a26-ix-list .t { font-family: var(--a26-disp); font-size: 17px; font-weight: 900; }
.a26-ix-list .s { font-size: 12px; font-weight: 700; opacity: .6; }
.a26-ix-list button.cur .t { text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 3px; }
.a26-ix-list button:hover .n { opacity: 1; }
.a26-ix-enter-active, .a26-ix-leave-active { transition: opacity .25s ease, transform .35s var(--a26-ease); }
.a26-ix-enter-from, .a26-ix-leave-to { opacity: 0; transform: translateY(24px); }

/* 桌面：左侧主数字固定，右侧细节 */
@media (min-width: 960px) {
  .a26-hd { height: 52px; padding: 0 40px; font-size: 13px; }
  .a26-pg { padding: 112px 0 104px; display: flex; flex-direction: column; justify-content: center; }
  .pg-in { --gut: 0px; width: 100%; max-width: 1280px; margin: 0 auto; padding: 0 56px; box-sizing: border-box; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); column-gap: clamp(56px, 7vw, 112px); align-items: start; }
  .pg-in.solo { grid-template-columns: minmax(0, 860px); }
  .pg-in.wide { grid-template-columns: minmax(0, 1fr); row-gap: 36px; }
  .pg-in.wide .pg-lead { position: static; }
  .pg-lead { position: sticky; top: 112px; }
  .pg-main { margin-top: 0; padding-top: 6px; }
  .opened > .pg-in { padding-top: 104px; padding-bottom: 104px; }
  .a26-pg.opened { justify-content: flex-start; }
  .split > .pg-in { --side: max(56px, calc((100vw - 1280px) / 2 + 56px)); max-width: none; min-height: 100svh; padding: 0; column-gap: 0; align-items: stretch; grid-template-columns: minmax(0, 43fr) minmax(0, 57fr); }
  .split .pg-lead, .split.opened .pg-lead { position: static; box-sizing: border-box; padding: 0 clamp(36px, 4vw, 72px) 0 var(--side); }
  /* 左栏内容停在屏幕中间，右栏长的时候跟着滚 */
  .split .pg-lead-in { position: sticky; top: var(--st, 0px); box-sizing: border-box; min-height: 100svh; padding: 92px 0 64px; display: flex; flex-direction: column; justify-content: center; }
  .a26-deck [data-fit] { transform: scale(var(--z)); transform-origin: 0 0; margin-bottom: var(--zb); }
  .a26-deck .op[data-fit] { --mx: var(--zx); width: calc(100% / var(--z)); padding-top: var(--zp); }
  .split .pg-main { box-sizing: border-box; min-height: 100svh; padding: 92px var(--side) 88px clamp(40px, 4.6vw, 84px); display: flex; flex-direction: column; justify-content: center; }

  .cv { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); align-content: center; column-gap: clamp(48px, 6vw, 96px); max-width: 1280px; width: 100%; margin: 0 auto; padding: 0 56px; box-sizing: border-box; }
  .cv-text { grid-column: 1; align-self: center; }
  .cv-k { font-size: 22px; }
  .cv-year { font-size: clamp(150px, 16vw, 250px); }
  .cv-sub { font-size: 44px; }
  .cv-waffle { grid-column: 2; align-self: center; margin: 0; padding: 0; }
  .wf { grid-template-columns: repeat(var(--wcols), minmax(0, 1fr)); gap: 4px; }
  .wf i { border-radius: 3px; }

  .bn-ribbon { height: clamp(200px, 100svh - 540px, 360px); margin-top: 0; }
  .bn-ribbon span { font-size: clamp(56px, 6.4vw, 96px); }
  .bn-body { max-width: 1280px; width: 100%; margin: 0 auto; padding: 32px 56px 0; box-sizing: border-box; }
  .bn-name { font-size: 48px; }
  .bn-body.two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: auto auto 1fr; column-gap: clamp(48px, 6vw, 96px); align-items: start; }
  .bn-body.two > * { grid-column: 1; }
  .bn-body.two > .bn-list { grid-column: 2; grid-row: 1 / span 3; width: 100%; margin-top: 0; }
  .bn-sub { font-size: 19px; }

  .fin { padding-top: 0; }
  .fin.has-card { width: 100%; max-width: 1168px; box-sizing: border-box; }
  .end-t { font-size: 72px; }
  .end-actions { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 12px 18px; }

  .a26-ix-in { padding: 0 40px 56px; }
  .a26-ix-head { height: 72px; font-size: 24px; }
  .a26-ix-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (prefers-reduced-motion: reduce) {
  .cv-year span, .cv-sub, .wf i, .bn-ribbon { animation: none; }
}
</style>

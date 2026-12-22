<template>
  <div class="a26" :style="{ '--cur-bg': cur.bg, '--cur-fg': cur.fg }">
    <header class="a26-hd">
      <span class="a26-hd-t">{{ cur.section }} · {{ cur.title }}</span>
      <button type="button" class="a26-hd-idx" aria-haspopup="dialog" @click="indexOpen = true">
        目录 <span class="num">{{ active + 1 }} / {{ pages.length }}</span>
      </button>
    </header>

    <main ref="deckRef" class="a26-deck" tabindex="-1" @scroll.passive="onScroll">
      <section v-if="!site" id="error" data-slide class="a26-pg" :style="{ '--bg': PAL.navy, '--fg': PAL.white }">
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
          class="a26-pg"
          :class="pg.kind ? `k-${pg.kind}` : ''"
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
              <figcaption>每格 {{ waffle.per }} 篇今年的新作，颜色代表类别</figcaption>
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
                <p class="bn-sub">1 月 1 日到 {{ asOfLabel }}，没有找到你的投票、回帖或编辑。<br>投一票，明年这里就有你了。</p>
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
            <p class="end-t">明年见。</p>
            <figure v-if="me" class="end-card">
              <img v-if="cardUrl" :src="cardUrl" :alt="`${me.name} 的 2026 年度卡片`" width="1080" height="1440">
            </figure>
            <div v-else class="end-cards">
              <div v-for="m in summary" :key="m.k" :style="{ background: m.bg }">
                <div class="k">{{ m.k }}</div>
                <div class="v num">{{ m.v }}</div>
              </div>
            </div>
            <div class="end-actions">
              <template v-if="me">
                <button v-if="canShare" type="button" class="pill solid" :disabled="!cardUrl" @click="shareCard">分享这张图</button>
                <a v-else class="pill solid" :class="{ off: !cardUrl }" :href="cardUrl || undefined" :download="`SCP-CN-2026-${me.name}.png`">保存这张图</a>
                <button type="button" class="pill line" @click="copyLink">{{ copied ? '链接已复制' : '复制链接' }}</button>
              </template>
              <NuxtLink to="/" target="_blank" class="txtbtn">去 SCPPER 看完整数据</NuxtLink>
              <button type="button" class="txtbtn" @click="go(0)">回到开头</button>
            </div>
            <input v-if="me && manualLink" class="end-link" type="text" readonly :value="manualLink" aria-label="个人页链接" @focus="($event.target as HTMLInputElement).select()">
            <div class="end-note">
              <p class="b">口径说明</p>
              <p>统计范围 2026 年 1 月 1 日至 {{ asOfLabel }}，同比为 2025 年同期。投票按 UTC 日期计，一天从北京时间早上 8 点算起。全站的作品数不含已经删除的。新用户的第一票按首次投票当天算，同一天投的几篇都算。“投票最像”比较的是今年 +1 过的作品，只在 +1 数量相近的人之间比。关键词由程序分词得出，全站作品只用原创，去掉了虚词、代码和用户名；评论按条计，同一条里重复只算一次。</p>
            </div>
          </div>

          <!-- 普通页：左侧主数字（桌面端固定），右侧细节 -->
          <div v-else class="pg-in" :class="{ solo: !pg.wide && !mainOf(pg).length, wide: pg.wide }">
            <div class="pg-lead">
              <Annual2026Block v-for="(b, i) in leadOf(pg)" :key="i" :b="b" />
            </div>
            <div v-if="mainOf(pg).length" class="pg-main">
              <Annual2026Block v-for="(b, i) in mainOf(pg)" :key="i" :b="b" />
            </div>
          </div>
        </section>
      </template>
    </main>

    <Transition name="a26-ix">
      <div v-if="indexOpen" class="a26-ix" role="dialog" aria-modal="true" aria-label="目录" @click.self="indexOpen = false">
        <div class="a26-ix-in">
          <div class="a26-ix-head">
            <span>目录</span>
            <button type="button" @click="indexOpen = false">关闭</button>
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
import type { A26Block, A26Category, A26Img, A26Page, A26Person, A26Site, A26Tie, A26User, A26Wall, A26Work } from '~/composables/useAnnual2026'
import { CAT_COLORS, PAL, dayLabel, fmtGrowth, fmtInt, fmtPct, fmtWan, isoDay } from '~/composables/useAnnual2026'
import { useAuth } from '~/composables/useAuth'
import { normalizeBffBase, resolveAssetUrl } from '~/utils/assetUrl'
import type { A26CardData } from '~/utils/annual2026Card'
import { A26_CARD_H, A26_CARD_W, drawAnnual2026Card } from '~/utils/annual2026Card'

definePageMeta({ layout: 'blank' })
useHead({
  title: '2026 年度总结（预览）',
  meta: [{ name: 'description', content: 'SCP 中文站 2026 年度数据：各类作品、年度高分、竞赛、翻译、投票、新用户与讨论区，以及个人数据。' }]
})

const { $bff } = useNuxtApp()
const bffBase = normalizeBffBase((useRuntimeConfig().public as any)?.bffBase)
const { user: authUser } = useAuth()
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
    { ty: 'h', text, note: big > 1 ? `大头像是 +1 最多的 ${big} 人` : big ? '大头像是 +1 最多的人' : undefined },
    { ty: 'avatars', items: show.map(([wid, name]) => ({ wid, name })), big, more: Math.max(0, total - show.length) }
  ]
}
/** 小字里的署名：头像 + 名字，tail 接在名字后面 */
const byline = (w: A26Work, tail = ''): { s: string; by?: A26Person[] } => ({ s: w.authors.map(a => keep(a.name)).join('、') + (tail ? `\u00A0· ${keep(tail)}` : ''), by: w.authors })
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
const USER_CAT: Record<string, string> = { SCP: 'SCP', 故事: '故事', 'GoI 格式': 'GoI 格式', 被放逐者: '被放逐者的图书馆', 流浪者: '被放逐者的图书馆', 艺术: '艺术作品', 文章: '文章' }
const FIRST_DID: Record<string, string> = { vote: '投出第一票', forum_post: '发出第一个帖', revision: '第一次编辑页面', attribution: '发表第一篇作品' }
// 图书馆书架上单独上色的前三种典籍
const BOOK_C = [PAL.ink, PAL.yellow, PAL.orange]
const SPECTRUM = [PAL.ink, '#555555', '#9A9A9A', PAL.sky, PAL.orange]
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
  return { per, tiles, cols: best(16, 18), wcols: best(18, 24) }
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

  // 概览
  const tot: [string, [number, number]][] = [
    ['原创', t.liveOriginals], ['翻译', t.liveTranslations],
    ['投票', t.votes], ['投票人数', t.voters],
    ['编辑', t.revisions], ['编辑人数', t.editors],
    ['回帖', t.posts], ['回帖人数', t.posters]
  ]
  Work({ id: 'overview', title: '概览', bg: PAL.green, blocks: [
    { ty: 'hero', lead: true, label: '今年发布的作品', big: fmtInt(total), unit: '篇' },
    { ty: 'panel', lead: true, k: '平均每天发布', v: (total / (cv.length || 1)).toFixed(1), u: '篇', bg: PAL.ink, fg: PAL.white },
    { ty: 'h', text: '全站数据', note: '与 2025 年同期相比' },
    { ty: 'grid', size: 'l', items: tot.map(([k, v]) => ({ v: v[1] >= 1e5 ? fmtWan(v[1]) : fmtInt(v[1]), k, d: fmtGrowth(v[0], v[1]) })) }
  ] })

  // 作品构成
  const big = comp[0]
  const monAll = Array.from({ length: 12 }, (_, m) => comp.map(c => {
    const x = s.categories[c.cat]?.monthly[m]
    return { v: x ? x[0] + x[1] : 0, c: CAT_COLORS[c.cat] || PAL.gray }
  }))
  const monSum = monAll.map(col => col.reduce((a, g) => a + g.v, 0))
  const mAll = argmax(monSum)
  Work({ id: 'composition', title: '作品构成', blocks: nn<A26Block>([
    big && { ty: 'hero', lead: true, label: '发布最多的类别', big: CAT_SHORT[big.cat] || big.label, text: true, sub: `${fmtInt(big.orig + big.transl)} 篇，占全部新作的 ${pct0((big.orig + big.transl) / total)}。` },
    { ty: 'mirror', lead: true, items: comp.map(c => ({ k: CAT_SHORT[c.cat] || c.label, up: c.orig, dn: c.transl, c: CAT_COLORS[c.cat] || PAL.gray })) },
    { ty: 'h', text: '每月发布' },
    { ty: 'vstack', ht: 300, legend: comp.map(c => ({ k: CAT_SHORT[c.cat] || c.label, c: CAT_COLORS[c.cat] || PAL.gray })), items: monAll, tagAt: mAll, tag: `${mAll + 1} 月 · ${fmtInt(monSum[mAll])} 篇`, labels: monAll.map((_, i) => String(i + 1)) }
  ]) })

  // ---- 各类别 ----
  const share = (n: number) => `占全部新作的 ${pct0(n / total)}。`
  const catGrid = (d: A26Category): A26Block => ({ ty: 'grid', lead: true, items: [{ v: fmtInt(d.orig), k: '原创' }, { v: fmtInt(d.transl), k: '翻译' }, { v: signed(d.median), k: '评分中位数' }, { v: signed(d.mean == null ? null : Math.round(d.mean)), k: '评分平均数' }] })
  const poster = (w: A26Work, k: string, bg: string, fg: string): A26Block => ({ ty: 'poster', k, v: signed(w.rating), t: w.title, to: `/page/${w.wid}`, ...byline(w), img: pic(w.img), bg, fg })
  // 榜上原创和翻译都有时才标明是哪一种
  const rank = (ws: A26Work[], from = 0) => ws.map((w, i) => ({ n: String(i + 1 + from), t: w.title, to: `/page/${w.wid}`, ...byline(w, new Set(ws.map(x => x.kind)).size > 1 ? kindLabel(w.kind) : ''), v: signed(w.rating) }))
  const makers = (d: A26Category): A26Block => ({ ty: 'duo', cells: nn([
    d.authors.length > 0 && { text: '原创作者', note: '按总分', items: d.authors.slice(0, 3).map((a, i) => ({ n: String(i + 1), t: a.name, av: a, to: a.wid ? `/user/${a.wid}` : undefined, s: `${a.works} 篇`, v: signed(a.rating) })) },
    d.translators.length > 0 && { text: '译者', note: '按篇数', items: d.translators.slice(0, 3).map((a, i) => ({ n: String(i + 1), t: a.name, av: a, to: a.wid ? `/user/${a.wid}` : undefined, s: `总分 ${signed(a.rating)}`, v: `${a.works} 篇` })) }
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
  type FeatCard = Extract<A26Block, { ty: 'feats' }>['items'][number]
  const feat = (cat: string, key: keyof typeof FEAT, k?: string): FeatCard | null => {
    const w = ft?.feats[cat]?.[key]
    if (!w) return null
    const [v, u] = FEAT[key][1](w.n)
    return { k: k || FEAT[key][0], v: v!, u: u!, t: w.title, to: `/page/${w.wid}`, ...byline(w), img: monthShown.has(w.wid) ? undefined : pic(w.img) }
  }
  const feats = (items: (FeatCard | false | null | undefined)[], bg: string = PAL.ink, fg: string = PAL.white): A26Block | null => {
    const x = nn(items)
    return x.length ? { ty: 'feats', items: x, bg, fg } : null
  }

  // SCP：项目等级、异常标签、编号
  const scp = s.categories.scp
  if (scp) {
    const oc = [...(scp.objectClass || [])].sort((a, b) => b[1] - a[1])
    const ocRows: [string, number][] = oc.length > 7 ? [...oc.slice(0, 6), [`其余 ${oc.length - 6} 项`, oc.slice(6).reduce((a, o) => a + o[1], 0)]] : oc
    const sl = ex?.slots
    Work({ id: 'cat-scp', title: 'SCP', bg: PAL.sky, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: 'SCP', big: fmtInt(scp.n), unit: '篇', sub: share(scp.n) },
      catGrid(scp),
      ocRows.length > 0 && { ty: 'h', lead: true, text: '项目等级' },
      ocRows.length > 0 && { ty: 'hbars', lead: true, items: ocRows.map(([k, v], i) => ({ k, v, label: fmtInt(v), c: i === 0 ? PAL.ink : PAL.white })) },
      scp.top[0] && poster(scp.top[0], '分数最高', PAL.ink, PAL.white),
      { ty: 'list', items: rank(scp.top.slice(1), 1) },
      !!ft?.scpTags.length && { ty: 'h', text: '原创 SCP 的常见标签', note: '篇数' },
      !!ft?.scpTags.length && { ty: 'bubbles', items: ft.scpTags.map(([k, n]) => ({ k, n })) },
      sl && { ty: 'h', text: `SCP-CN-${sl.start} 到 ${sl.start + 999}`, note: '一格是 10 个编号' },
      sl && { ty: 'hundred', items: [
        { k: '今年发布', v: sl.new, label: fmtInt(sl.new), c: PAL.ink },
        { k: '往年发布', v: sl.old, label: fmtInt(sl.old), c: '#4A7F99' },
        { k: '空缺', v: sl.empty, label: fmtInt(sl.empty), c: PAL.white }
      ] },
      feats([feat('scp', 'discussed'), feat('scp', 'longest'), feat('scp', 'revised')]),
      makers(scp)
    ]) })
  }

  // 故事：开头第一句
  const tale = s.categories.tale
  if (tale) {
    const mon = tale.monthly.map(m => m[0] + m[1])
    const mi = argmax(mon)
    Work({ id: 'cat-tale', title: '故事', bg: PAL.yellow, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '故事', big: fmtInt(tale.n), unit: '篇', sub: share(tale.n) },
      catGrid(tale),
      { ty: 'vstack', lead: true, ht: 170, legend: [{ k: '原创', c: PAL.ink }, { k: '翻译', c: PAL.white }], items: tale.monthly.map(m => [{ v: m[0], c: PAL.ink }, { v: m[1], c: PAL.white }]), tagAt: mi, tag: `${mi + 1} 月 · ${fmtInt(mon[mi])} 篇`, labels: mon.map((_, i) => String(i + 1)) },
      !!ft?.quotes.length && { ty: 'h', text: '开头第一句' },
      !!ft?.quotes.length && { ty: 'quotes', items: ft.quotes.map(q => ({ q: q.q, t: `《${q.title}》`, to: `/page/${q.wid}`, ...byline(q) })) },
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
    Work({ id: 'cat-goi', title: 'GoI 格式', bg: PAL.violet, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: 'GoI 格式', big: fmtInt(goi.n), unit: '篇', sub: share(goi.n) },
      catGrid(goi),
      goi.top[0] && { ...poster(goi.top[0], '分数最高', PAL.yellow, PAL.ink), lead: true },
      org && { ty: 'h', text: '作品最多的组织', note: `篇数，共 ${org.orgs} 个组织` },
      org && { ty: 'tree', items: org.top.slice(0, 12).map(([k, n], i) => ({ k, n, c: i === 0 ? PAL.ink : i < 4 ? PAL.yellow : PAL.white, fg: i === 0 ? PAL.white : PAL.ink })) },
      { ty: 'h', text: '其他高分作品' },
      { ty: 'list', items: rank(goi.top.slice(1), 1) },
      feats([feat('goi', 'longest'), feat('goi', 'revised')]),
      makers(goi)
    ]) })
  }

  // 被放逐者的图书馆：书架与典籍
  const lib = s.categories.wanderers
  if (lib) {
    const L = ft?.library
    const nBooks = 3 // 单独上色的典籍数
    const shelfC = (b: number) => (b === -1 ? PAL.white : b >= 0 && b < nBooks ? BOOK_C[b]! : '#1F6B4C')
    const rows = L ? Array.from({ length: 12 }, (_, m) => ({ k: String(m + 1), books: L.shelf.filter(x => x[0] === m + 1).map(x => ({ h: 0.3 + 0.7 * Math.min(1, Math.sqrt(x[1] / 16000)), c: shelfC(x[2]) })) })) : []
    Work({ id: 'cat-wanderers', title: '图书馆', bg: PAL.green, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '被放逐者的图书馆', big: fmtInt(lib.n), unit: '篇', sub: share(lib.n) },
      catGrid(lib),
      !!L?.books.length && { ty: 'h', lead: true, text: '原创典籍', note: '今年收录的篇数' },
      !!L?.books.length && { ty: 'hbars', lead: true, items: L.books.slice(0, 7).map(([k, n], i) => ({ k, v: n, label: fmtInt(n), c: shelfC(i) })) },
      L && { ty: 'h', text: '今年的书架', note: '一本是一篇，越高字数越多' },
      L && { ty: 'shelf', rows, max: Math.max(...rows.map(r => r.books.length), 1), legend: [...L.books.slice(0, nBooks).map(([k], i) => ({ k, c: shelfC(i) })), { k: '其他原创', c: shelfC(99) }, { k: '翻译', c: shelfC(-1) }] },
      lib.top[0] && poster(lib.top[0], '分数最高', PAL.ink, PAL.white),
      { ty: 'list', items: rank(lib.top.slice(1), 1) },
      feats([feat('wanderers', 'longest'), feat('wanderers', 'revised')], PAL.yellow, PAL.ink),
      makers(lib)
    ]) })
  }

  // 艺术作品和文章
  const art = s.categories.art
  const article = s.categories.article
  if (art && article) {
    const mag = ft?.magazine
    Work({ id: 'cat-art', title: '艺术作品和文章', bg: PAL.pink, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '艺术作品和文章', big: fmtInt(art.n + article.n), unit: '篇' },
      { ty: 'grid', lead: true, items: [
        { v: fmtInt(art.n), k: '艺术作品', d: `原创 ${fmtInt(art.orig)}，翻译 ${fmtInt(art.transl)}` },
        { v: fmtInt(article.n), k: '文章', d: `原创 ${fmtInt(article.orig)}，翻译 ${fmtInt(article.transl)}` }
      ] },
      { ty: 'h', lead: true, text: '分数最高的艺术作品' },
      { ty: 'list', lead: true, items: rank(art.top) },
      !!ft?.gallery.length && { ty: 'gallery', items: ft.gallery.filter(g => !monthShown.has(g.wid)).map(g => ({ src: resolveAssetUrl(`/page-images/${g.asset}`, bffBase, { variant: 'low' }), w: g.w, h: g.h, t: g.title, to: `/page/${g.wid}`, ...byline(g) })) },
      { ty: 'h', text: '分数最高的文章' },
      { ty: 'list', items: rank(article.top) },
      feats([mag && { k: '今年出刊', v: fmtInt(mag.n), u: '期', t: mag.title, to: `/page/${mag.wid}`, s: '' }, feat('article', 'longest', '篇幅最长的文章')])
    ]) })
  }

  // 年度高分：每月一篇
  if (ft?.photos?.length) {
    Work({ id: 'photos', title: '配图', bg: PAL.ink, fg: PAL.white, wide: true, blocks: [
      { ty: 'hero', lead: true, label: '今年原创作品里的', big: '配图', text: true },
      { ty: 'photos', items: ft.photos.filter(g => !monthShown.has(g.wid) && !featShown.has(g.wid)).map(g => ({ src: pic([g.asset, g.w, g.h])!, w: g.w, h: g.h, t: g.title, to: `/page/${g.wid}` })) }
    ] })
  }

  const top = s.topWorks
  const t0 = top.original[0]
  if (t0) {
    Work({ id: 'top', title: '年度高分', blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '今年最高分', big: signed(t0.rating), sub: `《${t0.title}》`, by: t0.authors },
      { ty: 'h', lead: true, text: '原创前五名' },
      { ty: 'list', lead: true, items: top.original.slice(0, 5).map((w, i) => ({ n: String(i + 1), c: CAT_COLORS[w.cat], t: w.title, to: `/page/${w.wid}`, ...byline(w, CAT_LONG[w.cat] || w.cat), v: signed(w.rating) })) },
      !!ft?.monthTop.length && { ty: 'h', text: '每月最高分的原创' },
      !!ft?.monthTop.length && { ty: 'vtl', items: ft.monthTop.map(w => ({ k: `${w.m}月`, t: w.title, to: `/page/${w.wid}`, ...byline(w, CAT_LONG[w.cat] || w.cat), img: pic(w.img), v: signed(w.rating), c: CAT_COLORS[w.cat] })) }
    ]) })
  }

  // 篇幅
  if (ex) {
    const L = ex.length
    const by = Object.entries(ft?.lengthByCat || {}).sort((a, b) => b[1] - a[1])
    Work({ id: 'length', title: '篇幅', bg: PAL.orange, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '今年新作的总字数', big: wan(L.orig + L.transl), unit: '万字' },
      { ty: 'grid', lead: true, items: [{ v: wan(L.orig), u: '万字', k: '原创' }, { v: wan(L.transl), u: '万字', k: '翻译' }] },
      { ty: 'feats', bg: PAL.ink, fg: PAL.white, items: [
        { k: '最长的原创', v: (L.longest.han / 1e4).toFixed(1), u: '万字', t: L.longest.title, to: `/page/${L.longest.wid}`, s: `评分 ${signed(L.longest.rating)}` },
        { k: '50 分以上最短的原创', v: fmtInt(L.shortest.han), u: '字', t: L.shortest.title, to: `/page/${L.shortest.wid}`, s: `评分 ${signed(L.shortest.rating)}` }
      ] },
      by.length > 0 && { ty: 'h', text: '各类原创的字数中位数' },
      by.length > 0 && { ty: 'hbars', items: by.map(([k, v]) => ({ k: CAT_SHORT[k] || k, v, label: fmtInt(v), c: PAL.ink })) },
      { ty: 'h', text: '字数与评分', note: '原创 SCP 和故事，评分中位数' },
      { ty: 'hbars', items: L.bins.map(b => ({ k: b.label, v: b.median, label: signedHalf(b.median), c: PAL.white })) }
    ]) })
  }

  // 竞赛
  if (s.contests.length) {
    const ce = s.contests.reduce((a, c) => a + c.entries, 0)
    Work({ id: 'contests', title: '竞赛', bg: PAL.yellow, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: `${s.contests.length} 场竞赛的原创参赛作品`, big: fmtInt(ce), unit: '篇' },
      { ty: 'vtl', items: s.contests.map((c, i) => ({
        k: md(c.first), t: c.name || c.tag, s: `${c.authors} 位作者，截至 ${dayLabel(c.last, 0)}`, v: `${c.entries} 篇`, c: CONTEST_C[i % CONTEST_C.length],
        x: c.top ? { k: '最高分', t: c.top.title, to: `/page/${c.top.wid}`, v: signed(c.top.rating) } : undefined
      })) }
    ]) })
  }

  // 翻译
  const tr = s.translation
  Work({ id: 'translation', title: '翻译', blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '今年发布的翻译', big: fmtInt(t.liveTranslations[1]), unit: '篇', chip: fmtGrowth(t.liveTranslations[0], t.liveTranslations[1]), sub: `去年同期 ${fmtInt(t.liveTranslations[0])} 篇。` },
    { ty: 'grid', lead: true, items: [
      { v: fmtInt(tr.translators[1]), k: '译者', d: `去年 ${fmtInt(tr.translators[0])}` },
      { v: fmtInt(tr.retranslation[1]), k: '重译', d: `去年 ${fmtInt(tr.retranslation[0])}` },
      { v: fmtInt(tr.series10[1]), k: 'SCP-9000 段', d: `去年 ${fmtInt(tr.series10[0])}` },
      { v: fmtInt(s.exposure.translation.median), u: '票', k: '发布 30 天后的票数', d: `中位数，原创是 ${fmtInt(s.exposure.original.median)} 票` }
    ] },
    { ty: 'h', text: '各语种' },
    { ty: 'pairs', aLabel: '2025', bLabel: '2026', items: [...tr.branches].sort((a, b) => b.y2026 - a.y2026).map(b => ({ k: b.label, a: b.y2025, b: b.y2026, label: `${fmtInt(b.y2025)} → ${fmtInt(b.y2026)}`, c: b.key === 'en' ? PAL.sky : b.key === 'jp' ? PAL.orange : PAL.violet })) },
    top.translation.length > 0 && { ty: 'h', text: '分数最高的翻译' },
    top.translation.length > 0 && { ty: 'list', items: top.translation.slice(0, 5).map((w, i) => ({ n: String(i + 1), c: CAT_COLORS[w.cat], t: w.title, to: `/page/${w.wid}`, ...byline(w, CAT_LONG[w.cat] || w.cat), v: signed(w.rating) })) }
  ]) })

  // 作品关键词
  const kw = s.kw
  const w0 = kw?.works.wall[0]
  if (kw && w0) {
    Work({ id: 'kw-works', title: '作品关键词', bg: PAL.sky, blocks: [
      { ty: 'hero', lead: true, label: '今年原创作品里最常见的词', big: w0[0], text: true, sub: `在 ${fmtInt(w0[2])} 篇作品里出现了 ${fmtInt(w0[1])} 次。` },
      { ty: 'hundred', lead: true, items: [
        { k: `出现“${w0[0]}”的作品`, v: w0[2], label: `${fmtInt(w0[2])} 篇`, c: PAL.ink },
        { k: '其他作品', v: kw.works.n - w0[2], label: `${fmtInt(kw.works.n - w0[2])} 篇`, c: PAL.white }
      ] },
      { ty: 'h', text: '高频词', note: '出现次数' },
      { ty: 'wall', items: kw.works.wall.slice(0, 26).map(([k, n]) => ({ k, n })) },
      { ty: 'h', text: '各类作品的特色词' },
      { ty: 'kwrows', items: kw.works.cats.filter(c => c.words.length >= 3).map(c => ({ k: CAT_SHORT[c.cat] || c.cat, c: CAT_COLORS[c.cat] || PAL.gray, words: c.words.slice(0, 7).map(w => w[0]) })) }
    ] })
  }

  // 流行词
  if (s.words.length) {
    Work({ id: 'words', title: '流行词', bg: PAL.violet, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '今年作品里的流行词', big: s.words[0]!.word, text: true, sub: `${s.words[0]!.authors} 位作者用过，出现的比例是往年的 ${ratioTxt(s.words[0]!.ratio)} 倍。` },
      { ty: 'words', items: s.words.slice(1).sort((a, b) => b.ratio - a.ratio).map(w => ({ k: w.word, x: ratioTxt(w.ratio), s: `${w.label} · ${w.authors} 位作者用过` })) }
    ]) })
  }

  // 引用
  const ci = s.citations
  Work({ id: 'links', title: '引用', blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '链接到他人作品的新作', big: fmtInt(ci.citing), unit: '篇', sub: `占全部新作的 ${pct0(ci.citing / (ci.works || 1))}。` },
    { ty: 'h', text: '被引用最多的作品' },
    { ty: 'list', items: ci.classics.slice(0, 5).map((c, i) => ({ n: String(i + 1), t: c.title, to: c.wid ? `/page/${c.wid}` : undefined, s: `发布于 ${c.year} 年`, v: `${c.n} 次` })) },
    ci.new.length > 0 && { ty: 'h', text: '被引用最多的新作' },
    ci.new.length > 0 && { ty: 'list', items: ci.new.map((c, i) => ({ n: String(i + 1), t: c.title, to: c.wid ? `/page/${c.wid}` : undefined, v: `${c.n} 次` })) }
  ]) })

  // ---- 投票 ----
  const pk = argmax(cv)
  const avg = cv.reduce((a, b) => a + b, 0) / (cv.length || 1)
  const avgVoters = s.calendar.voters.reduce((a, b) => a + b, 0) / (s.calendar.voters.length || 1)
  const gapDays = new Set(Object.entries(s.calendar.notes).filter(([, n]) => n.includes('断档')).flatMap(([iso]) => [dayIndex(start, iso), dayIndex(start, iso) + 1]))
  let quiet = -1
  cv.forEach((v, i) => { if (!gapDays.has(i) && (quiet < 0 || v < (cv[quiet] ?? Infinity))) quiet = i })
  const topDays = [...(s.calendar.topDays || [])].sort((a, b) => a.day - b.day)
  Vote({ id: 'daily', title: '每日投票', blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '平均每天投出', big: fmtInt(avg), unit: '票' },
    { ty: 'grid', lead: true, items: nn([{ v: fmtInt(avgVoters), k: '日均投票人数' }, quiet >= 0 && { v: dayLabel(start, quiet), k: '投票最少的一天', d: `${fmtInt(cv[quiet])} 票` }]) },
    { ty: 'line', values: cv, peak: pk, marks: topDays.length ? topDays.map(d => d.day) : [pk], tag: `${dayLabel(start, pk)} · ${fmtInt(cv[pk])} 票`, labels: ['1 月', '4 月', '7 月', '10 月', '12 月'] },
    topDays.length > 0 && { ty: 'h', text: '投票最多的日子', note: '当天得票最多的作品' },
    topDays.length > 0 && { ty: 'vtl', items: topDays.map(d => ({ k: md(isoDay(start, d.day)), t: `${fmtInt(d.votes)} 票`, s: `《${d.title}》${d.n} 票`, sTo: `/page/${d.wid}`, c: PAL.sky })) }
  ]) })

  const ar = s.archive
  const old = ar.byYear.filter(y => y.year < 2026)
  const om = argmax(old.map(y => y.votes))
  Vote({ id: 'archive', title: '往年页面', bg: PAL.orange, blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '投给往年页面的票', big: pct0(ar.oldShare), chip: `去年 ${pct0(ar.oldShare2025)}` },
    old.length > 0 && { ty: 'vbars', lead: true, ht: 160, items: old.map((y, i) => ({ v: y.votes, c: i === om ? PAL.ink : PAL.white })), tagAt: om, tag: `${old[om]!.year} 年的页面 · ${fmtWan(old[om]!.votes)} 票`, labels: old.map(y => ((y.year - old[0]!.year) % 3 === 0 ? String(y.year) : '')) },
    { ty: 'h', text: '2020 年以前的页面', note: '今年得票' },
    { ty: 'list', items: ar.evergreen.map((e, i) => ({ n: String(i + 1), t: e.title, to: e.wid ? `/page/${e.wid}` : undefined, s: `发布于 ${e.year} 年`, v: `${fmtInt(e.votes)} 票` })) }
  ]) })

  Vote({ id: 'cohorts', title: '投票者', bg: PAL.yellow, blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '2025、2026 年加入的用户投出了', big: pct0(s.cohortRecentShare), unit: '的票' },
    ex && { ty: 'grid', lead: true, items: [
      { v: fmtInt(ex.voteSpread.half), u: '人', k: '投出了全站一半的票' },
      { v: fmtInt(ex.voteSpread.one), u: '人', k: '全年只投了 1 票' }
    ] },
    { ty: 'h', text: '投票人加入网站的年份', note: '一格是 1% 的票' },
    { ty: 'hundred', items: s.cohorts.map((c, i) => ({ k: /年/.test(c.label) ? c.label : `${c.label} 年`, v: c.share, label: pct0(c.share), c: [PAL.ink, '#555555', '#9A9A9A', PAL.white, PAL.orange][i] || PAL.gray })) }
  ]) })

  // ---- 社区 ----
  const nc = s.newcomers
  const fw = s.firstWorks
  const vote = nc.firstType.vote || 0
  const post = nc.firstType.forum_post || 0
  const other = Math.max(0, nc.n - vote - post)
  Soc({ id: 'newcomers', title: '新用户', blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '今年加入的用户', big: fmtInt(nc.n), unit: '位' },
    { ty: 'hbars', lead: true, items: [
      { k: '新用户', v: nc.n, label: fmtInt(nc.n), c: PAL.ink },
      { k: '发过帖', v: nc.posted, label: fmtInt(nc.posted), c: PAL.sky },
      { k: '发过作品', v: nc.wrote, label: fmtInt(nc.wrote), c: PAL.orange }
    ] },
    { ty: 'panel', lead: true, k: '加入三个月内再次活动的新用户', v: pct0(nc.returned), note: `去年 ${pct0(nc.returned2025)}`, bg: PAL.green, fg: PAL.ink },
    { ty: 'h', text: '首次活动' },
    { ty: 'stack', items: [
      { k: '投票', v: vote / nc.n, label: pct0(vote / nc.n), c: PAL.sky },
      { k: '发帖', v: post / nc.n, label: pct0(post / nc.n), c: PAL.yellow },
      { k: '其他', v: other / nc.n, label: pct0(other / nc.n), c: PAL.ink }
    ] },
    ex && { ty: 'h', text: '新用户的第一票投给了' },
    ex && { ty: 'list', items: ex.firstVotes.top.map((x, i) => ({ n: String(i + 1), t: x.title, to: `/page/${x.wid}`, s: x.down > x.votes / 2 ? `今年得 ${fmtInt(x.votes)} 票，其中 −1 有 ${fmtInt(x.down)} 票` : `发布于 ${x.year} 年`, v: `${fmtInt(x.n)} 人` })) },
    { ty: 'h', text: '新作者' },
    { ty: 'grid', items: [
      { v: fmtInt(fw.debutAuthors), u: '位', k: '首次发表作品的作者' },
      { v: `第 ${fmtInt(nc.daysToWork)} 天`, k: '新用户发表首篇作品', d: '中位数' },
      { v: pct0(fw.debutRate), k: '首篇作品 30 天内被删除', d: `其他作者 ${pct0(fw.otherRate)}` },
      { v: fmtInt(fw.reposted), u: '篇', k: '删除后以同名重新发布' }
    ] }
  ]) })

  const fo = s.forum
  const rows = [...fo.response].sort((a, b) => b.rate - a.rate)
  const hp = argmax(fo.hours)
  const hourLabels = fo.hours.map((_, i) => (i === 0 ? '0 点' : [6, 12, 18, 23].includes(i) ? String(i) : ''))
  Soc({ id: 'forum', title: '讨论区', bg: PAL.sky, blocks: nn<A26Block>([
    { ty: 'hero', lead: true, label: '今年的回帖', big: fmtInt(t.posts[1]), unit: '条', chip: fmtGrowth(t.posts[0], t.posts[1]) },
    { ty: 'vbars', lead: true, ht: 170, items: fo.hours.map((v, i) => ({ v, c: i === hp ? PAL.ink : PAL.white })), tagAt: hp, tag: `${hp} 点发帖最多 · ${fmtInt(fo.hours[hp])} 条`, labels: hourLabels },
    { ty: 'h', text: '草稿与批判区' },
    { ty: 'grid', items: [
      { v: pct0(fo.critique.rate), k: '一周内得到回复的帖子' },
      { v: waitPhrase(fo.critique.waitH), k: '等待首条回复的时间', d: '中位数' }
    ] },
    rows.length > 0 && { ty: 'h', text: '各版块一周内回复率' },
    rows.length > 0 && { ty: 'hbars', max: 1, items: rows.map(r => ({ k: shortSection(r.section), v: r.rate, label: pct0(r.rate), c: r.section.includes('草稿') ? PAL.ink : PAL.white })) },
    ex && { ty: 'h', text: '回帖最多的讨论串' },
    ex && { ty: 'list', items: ex.threads.top.map((x, i) => ({ n: String(i + 1), t: x.title, s: `${fmtInt(x.people)} 人参与`, v: `${fmtInt(x.n)} 条` })) }
  ]) })

  // 评论关键词
  if (kw && kw.posts.wall.length) {
    const p = kw.posts
    const ys = p.top.byYear
    const last = ys.length - 1
    Soc({ id: 'kw-posts', title: '评论关键词', bg: PAL.green, blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '今年的评论关键词', big: p.top.word, text: true, sub: `${fmtInt(p.top.people)} 人在 ${fmtInt(p.top.n)} 条评论里提到过。` },
      { ty: 'h', lead: true, text: `每千条评论中提到 ${p.top.word} 的条数` },
      { ty: 'vbars', lead: true, ht: 170, items: ys.map((y, i) => ({ v: y[1] * 1000, c: i === last ? PAL.ink : PAL.white })), tagAt: last, tag: `${(ys[last]![1] * 1000).toFixed(1)} 条`, labels: ys.map(y => String(y[0])) },
      { ty: 'h', text: '年度关键词', note: '评论条数' },
      { ty: 'wall', items: p.wall.filter(w => w[0] !== p.top.word).slice(0, 26).map(([k, n]) => ({ k, n })) },
      { ty: 'h', text: '每月关键词' },
      { ty: 'vtl', items: p.months.map((m, i) => ({ k: `${i + 1}月`, t: m[0]?.[0] || '', s: m.slice(1, 4).map(w => w[0]).join('，') })).filter(r => r.t) },
      !!ex?.wholePosts.length && { ty: 'h', text: '最常见的短回帖', note: '条数' },
      !!ex?.wholePosts.length && { ty: 'hbars', items: ex.wholePosts.map(([k, n], i) => ({ k, v: n, label: fmtInt(n), c: i === 0 ? PAL.ink : PAL.white })) },
      !!ex?.emoji.length && { ty: 'h', text: '最常用的表情', note: '条数' },
      !!ex?.emoji.length && { ty: 'wall', items: ex.emoji.map(([k, n]) => ({ k: `${k}\uFE0F`, n })) } // FE0F：强制用彩色表情字形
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
const topThree = computed(() => (site.value?.topWorks.original || []).slice(0, 3).map((w, i) => ({ n: String(i + 1), t: w.title, to: `/page/${w.wid}`, ...byline(w), v: signed(w.rating) })))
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

  out.push(P({ id: 'me-overview', title: '概览', blocks: nn<A26Block>([
    { ty: 'hero', lead: true, av: u, label: `${u.name} 今年活跃`, big: fmtInt(ad), unit: '天' },
    dist && (beatTxt(u.beatDays)
      ? { ty: 'panel', lead: true, k: '活跃天数超过今年活跃用户的', v: beatTxt(u.beatDays), note: `全站中位数 ${fmtInt(dist.p50)} 天`, bg: PAL.green, fg: PAL.ink }
      : { ty: 'panel', lead: true, k: '全站活跃天数的中位数', v: fmtInt(dist.p50), u: '天', bg: PAL.green, fg: PAL.ink }),
    { ty: 'grid', size: 'l', items: nn([
      a && { v: fmtInt(a.works), k: '发表作品', d: a.works > a.live ? `${fmtInt(a.works - a.live)} 篇已删除` : undefined },
      u.votes && { v: fmtInt(u.votes.n), k: '投票', d: `+1 占 ${pct0(u.votes.up / (u.votes.n || 1))}` },
      u.forum && { v: fmtInt(u.forum.posts), k: '发帖', d: u.forum.threads ? `新开 ${fmtInt(u.forum.threads)} 帖` : undefined },
      u.edits && { v: fmtInt(u.edits.n), k: '编辑', d: `${fmtInt(u.edits.pages)} 个页面` },
      u.since && (u.newcomer ? { v: md(u.newcomer.first), k: '加入网站' } : { v: String(u.since), k: u.sinceApprox ? '加入年份（或更早）' : '加入年份' })
    ]) }
  ]) }))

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
    out.push(P({ id: 'me-first', title: '加入', blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '你加入网站的日子', big: md(n.first) },
      { ty: 'panel', lead: true, k: '今年加入的用户', v: fmtInt(s.newcomers.n), u: '位', bg: PAL.green, fg: PAL.ink },
      steps.length > 1 && { ty: 'vtl', items: steps },
      fv && { ty: 'h', text: fv.pages === 1 ? '你的第一票' : '你最早投票的作品', note: fv.pages > 3 ? `当天共 ${fmtInt(fv.pages)} 篇` : undefined },
      fv && { ty: 'list', items: fv.top.map(x => ({ n: '', t: x.title, to: `/page/${x.wid}`, s: x.same > 0 ? `另有 ${fmtInt(x.same)} 位新用户的第一票也投给了它` : undefined, v: `${x.year} 年` })) }
    ]) }))
  }

  // 作品
  const owRows = ow?.top.map((x, i) => ({ n: String(i + 1), t: x.title, to: `/page/${x.wid}`, s: `发布于 ${x.year} 年`, v: `${fmtInt(x.n)} 个` })) || []
  if (a) {
    const sup = a.supporters
    const tl = a.list || []
    out.push(P({ id: 'me-works', title: '作品', blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '你今年发表了', big: fmtInt(a.works), unit: '篇作品', sub: a.live === a.works ? undefined : a.live === 0 ? (a.works > 1 ? '后来都删除了。' : '后来删除了。') : `其中 ${fmtInt(a.works - a.live)} 篇后来删除了。` },
      { ty: 'grid', lead: true, items: nn([
        a.top[0] && { v: signed(a.top[0].rating), k: '最高分' },
        sup > 0 && { v: fmtInt(sup), k: '给你投 +1 的人' },
        a.citedBy > 0 && { v: fmtInt(a.citedBy), u: '次', k: '被别人的新作链接' }
      ]) },
      tl.length > 0 && { ty: 'h', text: a.live > tl.length ? `分数最高的 ${tl.length} 篇` : '今年的作品' },
      tl.length > 0 && { ty: 'vtl', items: tl.map(w => ({ k: md(w.d), t: w.title, to: `/page/${w.wid}`, s: `${CAT_LONG[w.cat] || w.cat} · ${kindLabel(w.kind)}`, img: pic(w.img), v: signed(w.rating), c: CAT_COLORS[w.cat] })) },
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
    out.push(P({ id: 'me-kw-works', title: '作品关键词', bg: PAL.sky, blocks: [
      { ty: 'hero', lead: true, label: `你今年的${what}关键词`, big: k0, text: true, sub: d0 > 1 ? `在 ${fmtInt(d0)} 篇作品里出现了 ${fmtInt(n0)} 次。` : `在作品里出现了 ${fmtInt(n0)} 次。` },
      { ty: 'h', text: `${fmtInt(kwk.n)} 篇${what}里的词`, note: '出现次数' },
      { ty: 'wall', items: kwkItems.map(([k, n]) => ({ k, n })) }
    ] }))
  } else if (ow && !a) {
    // 今年没有新作的老作者：看往年的作品
    out.push(P({ id: 'me-old-works', title: '往年的作品', bg: PAL.sky, blocks: nn<A26Block>([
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
    out.push(P({ id: 'me-votes', title: '投票', blocks: nn<A26Block>([
      { ty: 'hero', lead: true, label: '你投了', big: fmtInt(v.n), unit: '票', sub: v.down && v.up ? `+1 有 ${fmtInt(v.up)} 票，−1 有 ${fmtInt(v.down)} 票。` : v.up ? '全部是 +1。' : v.down ? '全部是 −1。' : undefined },
      v.n <= 12 && { ty: 'tokens', lead: true, items: [
        ...Array.from({ length: v.up }, () => ({ t: '+1', s: '', bg: PAL.sky, fg: PAL.ink })),
        ...Array.from({ length: v.down }, () => ({ t: '−1', s: '', bg: PAL.ink, fg: PAL.white }))
      ] },
      v.oldest && { ty: 'panel', lead: true, k: '投过的最早的作品', v: String(v.oldest.year), u: '年', note: v.oldest.title, to: `/page/${v.oldest.wid}`, bg: PAL.sky, fg: PAL.ink },
      v.oldShare != null && { ty: 'grid', lead: true, items: nn([{ v: pct0(v.oldShare), k: '投给往年页面' }, v.siteOldMedian != null && { v: pct0(v.siteOldMedian), k: '全站中位数' }]) },
      v.cats?.length && { ty: 'h', text: '投给各类作品的 +1' },
      v.cats?.length && { ty: 'hbars', items: v.cats.map(([k, n], i) => ({ k: USER_CAT[k] || k, v: n, label: fmtInt(n), c: i === 0 ? PAL.ink : PAL.sky })) },
      eras.length > 0 && { ty: 'h', text: '页面的发布年份' },
      eras.length > 0 && { ty: 'stack', items: eras.map(([k, n], i) => ({ k: /^\d{4}$/.test(k) ? `${k} 年` : k.replace(' 及以前', ' 年及以前'), v: n / eraSum, label: pct0(n / eraSum), c: SPECTRUM[i] || PAL.gray })) }
    ]) }))
  }

  const kr = u.kw?.reads
  const krItems = byCount(kr?.items)
  if (kr && krItems[0]) {
    const [k0, n0, d0] = krItems[0]
    out.push(P({ id: 'me-kw-reads', title: '阅读关键词', bg: PAL.violet, blocks: [
      { ty: 'hero', lead: true, label: '你的阅读关键词', big: k0, text: true, sub: d0 > 1 ? `在你投过票的 ${fmtInt(d0)} 篇作品里出现了 ${fmtInt(n0)} 次。` : `在你投过票的作品里出现了 ${fmtInt(n0)} 次。` },
      { ty: 'h', text: `你投过票的 ${fmtInt(kr.n)} 篇作品里的词`, note: '出现次数' },
      { ty: 'wall', items: krItems.map(([k, n]) => ({ k, n })) }
    ] }))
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
      favs.length > (twin ? 0 : 1) && { text: twin ? '你 +1 最多的作者' : '其次', items: ties(favs, twin ? 0 : 1) },
      fans.length > (twin || favs.length ? 0 : 1) && { text: twin || favs.length ? '给你 +1 最多的人' : '其次', items: ties(fans, twin || favs.length ? 0 : 1) }
    ])
    out.push(P({ id: 'me-people', title: '同好', bg: PAL.pink, blocks: nn<A26Block>([head, cells.length > 0 && { ty: 'duo', cells }]) }))
  }

  if (u.forum) {
    const f = u.forum
    const hrs = s.forum.hours
    out.push(P({ id: 'me-forum', title: '讨论区', blocks: nn<A26Block>([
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
    out.push(P({ id: 'me-kw-posts', title: '评论关键词', bg: PAL.yellow, blocks: [
      { ty: 'hero', lead: true, label: '你的评论关键词', big: kpItems[0][0], text: true, sub: `今年有 ${fmtInt(kpItems[0][1])} 条评论提到。` },
      { ty: 'h', text: '评论里的词', note: '评论条数' },
      { ty: 'wall', items: kpItems.map(([k, n]) => ({ k, n })) }
    ] }))
  }

  if (u.edits) {
    const e = u.edits
    const k = Math.max(1, Math.ceil(e.pages / 360))
    const mark = e.maint ? `${fmtInt(e.maint)} 个是别人的作品` : undefined
    out.push(P({ id: 'me-edits', title: '编辑', blocks: [
      { ty: 'hero', lead: true, label: '你编辑了', big: fmtInt(e.n), unit: '次', sub: `涉及 ${fmtInt(e.pages)} 个页面${mark ? `，其中 ${mark}` : ''}。`, mark, markBg: PAL.orange },
      { ty: 'h', text: '编辑过的页面', note: k > 1 ? `一个点是 ${k} 个页面` : '一个点是一个页面' },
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
    const bm = argmax(perMonth)
    const busiest = u.peak && u.peak.n > 1 ? u.peak : null // 每天都只有 1 次时没有“最多的一天”
    out.push(P({ id: 'me-days', title: '每日活动', blocks: nn<A26Block>([
      (u.streak || 0) > 1
        ? { ty: 'hero', lead: true, label: '最长连续活跃', big: fmtInt(u.streak), unit: '天' }
        : { ty: 'hero', lead: true, label: '今年活跃', big: fmtInt(ad), unit: '天' },
      { ty: 'grid', lead: true, cols: 2, wcols: 3, items: nn([
        busiest && { v: md(isoDay(start, busiest.day)), k: '最忙的一天', d: `${busiest.n} 次`, dot: PAL.orange },
        months > 1 && { v: String(months), u: '个月', k: '活跃的月份' },
        (u.reencounter || 0) > 0 && { v: fmtInt(u.reencounter), u: '个', k: '隔月重访的页面' }
      ]) },
      u.back && { ty: 'panel', lead: true, k: '距离上次活动', v: String(Number((u.back.days / 365.25).toFixed(1))), u: '年', note: `上次是 ${u.back.last.slice(0, 4)} 年 ${dayLabel(u.back.last, 0)}`, bg: PAL.orange, fg: PAL.ink },
      { ty: 'cal', days, start, hi: busiest?.day ?? -1, color: PAL.orange },
      ad >= 5 && months >= 2 && { ty: 'h', text: '每月活跃天数' },
      ad >= 5 && months >= 2 && { ty: 'vbars', ht: 130, items: perMonth.map((v, i) => ({ v, c: i === bm ? PAL.ink : PAL.orange })), tagAt: bm, tag: `${bm + 1} 月 · ${perMonth[bm]} 天`, labels: perMonth.map((_, i) => String(i + 1)) }
    ]) }))
  }

  // 没有作品可看的人留一页空白词位，放在最后
  if (!hasWorkWords && !(ow && !a)) {
    out.push(P({ id: 'me-kw-works', title: '作品关键词', bg: PAL.sky, blocks: [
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
    { k: '回帖', v: fmtWan(s.totals.posts[1]), bg: PAL.orange }
  ]
})

// ---------- 分享图 ----------
const cardUrl = ref('')
const canShare = ref(false)
let cardBlob: Blob | null = null
let cardSeq = 0

// 分享图上的词：作品和评论轮流取，不够再用阅读关键词补，最多 5 个
function cardWords(u: A26User): string[] {
  const a = byCount(u.kw?.works?.items).map(x => x[0])
  const b = byCount(u.kw?.posts?.items).map(x => x[0])
  const out: string[] = []
  for (let i = 0; i < 5; i++) for (const w of [a[i], b[i]]) if (w && !out.includes(w)) out.push(w)
  for (const [w] of byCount(u.kw?.reads?.items)) if (!out.includes(w)) out.push(w)
  return out.slice(0, 5)
}

function cardData(u: A26User): A26CardData {
  const days = new Array(site.value?.calendar.votes.length || 0).fill(0) as number[]
  for (const [d, n] of u.cal || []) if (d >= 0 && d < days.length) days[d] = n
  const top = u.author?.top[0]
  const fav = u.votes?.favAuthors?.[0]
  return {
    name: u.name,
    since: !u.since ? '' : u.since === 2026 ? '今年加入' : `${u.since} 年${u.sinceApprox ? '或更早' : ''}加入`,
    days,
    peak: u.peak?.day ?? -1,
    activeDays: u.activeDays || 0,
    stats: nn([
      u.votes && { k: '投票', v: fmtInt(u.votes.n) },
      u.forum && { k: '发帖', v: fmtInt(u.forum.posts) },
      u.edits && { k: '编辑', v: fmtInt(u.edits.n) },
      u.author && { k: '发表作品', v: fmtInt(u.author.works) }
    ]),
    words: cardWords(u),
    line: top ? { k: `今年分数最高的作品 ${signed(top.rating)}`, v: top.title } : fav ? { k: '+1 最多的作者', v: fav.name } : null,
    url: `${window.location.host}/annual2026`
  }
}

/** 头像和页面同源，画进 canvas 后仍能导出；取不到就不画 */
async function loadAvatar(wid: number) {
  const img = new Image()
  img.src = `/api/avatar/${wid}`
  const ok = await Promise.race([img.decode().then(() => true, () => false), new Promise<boolean>(res => setTimeout(res, 4000, false))])
  return ok ? img : null
}

async function buildCard() {
  const u = me.value
  const seq = ++cardSeq
  if (cardUrl.value) { URL.revokeObjectURL(cardUrl.value); cardUrl.value = '' }
  cardBlob = null
  if (!u) return
  // canvas 不会自动触发字体下载，要先等页面字体就绪
  const data = cardData(u)
  await Promise.allSettled([document.fonts.load('900 100px "A26 Inter"', '2026'), document.fonts.load('900 100px "A26 Display"', `年度关键词${data.name}${data.words.join('')}${data.line?.v || ''}`)])
  const cv = document.createElement('canvas')
  cv.width = A26_CARD_W
  cv.height = A26_CARD_H
  const ctx = cv.getContext('2d')
  if (!ctx || seq !== cardSeq) return
  data.avatar = await loadAvatar(u.wid)
  if (seq !== cardSeq) return
  drawAnnual2026Card(ctx, data)
  const blob = await new Promise<Blob | null>(res => cv.toBlob(res, 'image/png'))
  if (!blob || seq !== cardSeq) return
  cardBlob = blob
  cardUrl.value = URL.createObjectURL(blob)
}

async function shareCard() {
  if (!cardBlob || !me.value) return
  const file = new File([cardBlob], `SCP-CN-2026-${me.value.name}.png`, { type: 'image/png' })
  try { await navigator.share({ files: [file] }) } catch { /* 用户取消分享 */ }
}
watch(me, () => { if (import.meta.client) buildCard() })

// ---------- 翻页与定位 ----------
const deckRef = ref<HTMLElement | null>(null)
const active = ref(0)
const indexOpen = ref(false)
const copied = ref(false)
const manualLink = ref('')
const cur = computed(() => pages.value[active.value] || pages.value[0]!)
let raf = 0

// 当前页 = 顶边已经越过页眉中线的最后一页。
// 不用 IntersectionObserver：页面首尾相接，上一页的底边贴着视口顶部时也会被报为"相交"，往回翻会多跳一页。
function syncActive() {
  raf = 0
  const top = (deckRef.value?.scrollTop || 0) + 24
  let k = 0
  deckRef.value?.querySelectorAll<HTMLElement>('[data-slide]').forEach((el, i) => { if (el.offsetTop <= top) k = i })
  active.value = k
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

async function loadUser(wid: number) {
  lastWid = wid
  userLoading.value = true
  userError.value = null
  try {
    me.value = await ($bff as any)(`/annual-summary/2026/users/${wid}.json`) as A26User
    noRecord.value = false
    manualLink.value = ''
    const url = new URL(window.location.href)
    url.searchParams.set('u', String(wid))
    window.history.replaceState(window.history.state, '', url.toString())
  } catch (e: any) {
    me.value = null
    noRecord.value = (e?.response?.status ?? e?.statusCode) === 404
    if (!noRecord.value) userError.value = '加载失败，请稍后再试。'
  } finally {
    userLoading.value = false
    await nextTick()
    syncActive()
  }
}

async function copyLink() {
  if (!me.value) return
  const url = `${window.location.origin}/annual2026?u=${me.value.wid}`
  if (!await copyText(url)) { manualLink.value = url; return }
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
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
  if (indexOpen.value) {
    if (ev.key === 'Escape') indexOpen.value = false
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
  deckRef.value?.focus({ preventScroll: true }) // 让上下键、空格直接滚动页面
  try { canShare.value = window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }) } catch { canShare.value = false }
  const u = new URL(window.location.href).searchParams.get('u')
  const hash = window.location.hash.slice(1)
  if (u && /^\d+$/.test(u)) await loadUser(Number(u)) // 嵌在 Wikidot 里时由 ListUsers 填进来
  else if (myWid.value) await loadUser(myWid.value) // 直接打开时用 SCPPER 账号绑定的 Wikidot 用户
  if (hash) {
    await nextTick()
    const el = document.getElementById(hash)
    if (el && deckRef.value) deckRef.value.scrollTop = el.offsetTop
  }
})
onBeforeUnmount(() => { cardSeq++; if (cardUrl.value) URL.revokeObjectURL(cardUrl.value); cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey) })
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
  background: var(--cur-bg); color: var(--cur-fg); font-size: 12px; font-weight: 700; transition: background-color .35s ease, color .35s ease; }
.a26-hd-t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.a26-hd-idx { display: flex; align-items: center; gap: 8px; padding: 6px 12px; margin-right: -12px; border: 0; border-radius: 999px; background: none; color: inherit; font-size: inherit; font-weight: 800; cursor: pointer; }
.a26-hd-idx .num { opacity: .65; font-weight: 700; }
.a26-hd-idx:hover { background: color-mix(in srgb, currentColor 12%, transparent); }

.a26-deck { outline: none; position: absolute; inset: 0; overflow-y: auto; overflow-x: hidden; scroll-snap-type: y proximity; overscroll-behavior: contain; }
.a26-pg { position: relative; box-sizing: border-box; min-height: 100svh; padding: 76px 0 80px; background: var(--bg); color: var(--fg); scroll-snap-align: start; overflow-x: clip; }
.pg-in { --gut: 20px; }
.pg-main { margin-top: 40px; }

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
.cv-waffle figcaption { margin-top: 10px; font-size: 12px; font-weight: 700; opacity: .75; }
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
.end-link { box-sizing: border-box; width: min(560px, 100%); height: 48px; margin-top: 14px; padding: 0 16px; border: 2px solid currentColor; border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 15px; }

/* 结尾 */
.fin { padding: 24px 20px 0; max-width: 760px; margin: 0 auto; }
.end-t { margin: 0; font-family: var(--a26-disp); font-size: 46px; font-weight: 900; line-height: 1.15; }
.end-cards { margin-top: 28px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.end-cards > div { color: #0e0e0e; border-radius: 18px; padding: 16px; }
.end-cards .k { font-size: 12px; font-weight: 700; }
.end-cards .v { margin-top: 2px; font-weight: 900; font-size: 28px; }
.end-actions { margin-top: 32px; display: flex; flex-direction: column; gap: 6px; }
.end-card { margin: 24px 0 0; aspect-ratio: 3 / 4; background: rgba(255, 255, 255, .08); border: 2px solid rgba(255, 255, 255, .35); }
.end-card img { display: block; width: 100%; height: 100%; }
.a26 .pill.off { opacity: .5; pointer-events: none; }
.a26 a.txtbtn { display: inline-flex; align-items: center; justify-content: center; }
.end-note { margin-top: 28px; border-top: 2px solid rgba(255, 255, 255, .4); padding-top: 14px; font-size: 12px; line-height: 1.8; opacity: .8; }
.end-note p { margin: 0; }
.end-note .b { margin-bottom: 6px; font-weight: 900; }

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

  .cv { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); align-content: center; column-gap: clamp(48px, 6vw, 96px); max-width: 1280px; width: 100%; margin: 0 auto; padding: 0 56px; box-sizing: border-box; }
  .cv-text { grid-column: 1; align-self: center; }
  .cv-k { font-size: 22px; }
  .cv-year { font-size: clamp(150px, 16vw, 250px); }
  .cv-sub { font-size: 44px; }
  .cv-waffle { grid-column: 2; align-self: center; margin: 0; padding: 0; }
  .wf { grid-template-columns: repeat(var(--wcols), minmax(0, 1fr)); gap: 4px; }
  .wf i { border-radius: 3px; }

  .bn-ribbon { height: 360px; margin-top: 0; }
  .bn-ribbon span { font-size: clamp(56px, 6.4vw, 96px); }
  .bn-body { max-width: 1280px; width: 100%; margin: 0 auto; padding: 32px 56px 0; box-sizing: border-box; }
  .bn-name { font-size: 48px; }
  .bn-body.two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: auto auto 1fr; column-gap: clamp(48px, 6vw, 96px); align-items: start; }
  .bn-body.two > * { grid-column: 1; }
  .bn-body.two > .bn-list { grid-column: 2; grid-row: 1 / span 3; width: 100%; margin-top: 0; }
  .bn-sub { font-size: 19px; }

  .fin { padding-top: 0; }
  .end-t { font-size: 72px; }
  .end-cards { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .end-cards .v { font-size: 34px; }
  .end-actions { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 12px 18px; }
  .fin.has-card { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto 1fr; column-gap: clamp(56px, 7vw, 112px); width: 100%; max-width: 1168px; box-sizing: border-box; }
  .fin.has-card .end-card { grid-column: 2; grid-row: 1 / span 3; margin: 0; height: min(76vh, 800px); }
  .fin.has-card .end-t { align-self: end; }

  .a26-ix-in { padding: 0 40px 56px; }
  .a26-ix-head { height: 72px; font-size: 24px; }
  .a26-ix-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (prefers-reduced-motion: reduce) {
  .cv-year span, .cv-sub, .wf i, .bn-ribbon { animation: none; }
}
</style>

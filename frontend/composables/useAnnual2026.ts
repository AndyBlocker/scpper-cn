// 2026 年度总结（演示版）的数据类型与格式化工具。
// 数据由离线脚本生成到 bff/data/annual-summary/2026/，经 BFF /annual-summary/:year/... 原样下发。

export type Pair = [number, number]

export interface A26Rep { k: string; works: A26Work[] }
export interface A26Site {
  v: number
  year: number
  asOf: string
  /** 生成时间，用来让浏览器在换数据后重新取个人数据 */
  build?: number
  demo?: boolean
  userCount: number
  totals: {
    votes: Pair; voters: Pair; revisions: Pair; editors: Pair; posts: Pair; posters: Pair
    newUsers: Pair; liveOriginals: Pair; liveTranslations: Pair
  }
  calendar: { start: string; votes: number[]; voters: number[]; notes: Record<string, string>; topDays?: A26TopDay[] }
  translation: {
    branches: { key: string; label: string; y2025: number; y2026: number }[]
    series10: Pair; retranslation: Pair; translators: Pair; jpTop3Share: number
  }
  exposure: {
    original: { median: number; n: number; ci: Pair }
    translation: { median: number; n: number; ci: Pair }
  }
  voteFlow: A26Flow
  cohortRecentShare: number
  archive: {
    byYear: { year: number; votes: number }[]
    oldShare: number; oldShare2025: number; fiveYearShare: number
    evergreen: (A26Ref & { votes: number })[]
  }
  newcomers: {
    n: number; posted: number; wrote: number; daysToWork: number
    /** 首次活动 → 今年做过什么 → 活跃天数；stay 是加入一周后（第 7–90 天）仍有活动的比例，[去年, 今年] */
    flow: A26Flow & { stay: [A26Rate, A26Rate] }
  }
  forum: {
    response: { section: string; rate: number; ci: Pair; n: number; waitH: number }[]
    hours: number[]
    critique: { rate: number; waitH: number; unanswered: number }
  }
  /** first / last 是中心页公布的起止日期，hub 是中心页，poster 是海报 */
  contests: { tag: string; name: string; entries: number; authors: number; first: string; last: string; hub: number | null; poster?: A26Img; pos?: string; median: number | null; top?: A26Work }[]
  contestStrata: { veteran: Pair; debut: Pair }
  firstWorks: {
    /** 30 天内被删除的比例：首篇作品与其他作品 */
    rate: number; n: number; otherRate: number; otherN: number
    debutAuthors: number; reposted: number
  }
  cwWords: { word: string; authors: number }[]
  kw?: A26SiteKw
  citations: {
    citing: number; works: number
    classics: (A26Ref & { n: number })[]
    new: (A26Ref & { n: number })[]
  }
  maintenance: { maintainers: number; works: number }
  composition: { cat: string; label: string; orig: number; transl: number }[]
  categories: Record<string, A26Category>
  topWorks: { original: A26Work[]; translation: A26Work[] }
  mosaic: string
  extra?: A26Extra
  features?: A26Features
  /** 编号格：[编号, 页面, 评分, 今年发布 1 / 往年 0, 作者]；slotSubs 是编号 → 副标题 */
  slots?: [number, number, number, number, string][]
  slotSubs?: Record<string, string>
  /** 某个词在每篇原创里出现的次数，按发布时间排：[月, 次数, 页面, 类别序号, 标题, 作者] */
  /** 最常见的词在作品里的原句，a / b 是词的前后两段 */
  kwic?: { word: string; lines: (A26Work & { a: string; b: string })[] }
  /** 个人各项名次的总人数 */
  rankN?: Record<string, number>
  /** 动物、关键词的代表作 */
  reps?: { animals: A26Rep[]; words: A26Rep[] }
  links?: A26Links
  inWorks?: A26InWorks
  coauthors?: A26Coauthors
  /** 分数最高的几篇原创今年的分数：from 是发布日（1 月 1 日 = 0），每 step 天一个点，最后一个点是截止日 */
  /** 每篇作品配图的主色 [颜色, 页面, 标题]：color 按色相排，gray 是黑白灰 */
  trending?: A26Trending
  userDist?: { activeDays: A26Dist | null; votes: A26Dist | null; posts: A26Dist | null; reencounterUsers: number; users: number }
}

export interface A26Rate { rate: number; n: number; ci: Pair }
/** 桑葚图：cols 是每一列的节点，links = [起点序号, 终点序号, 数量]；三列时是两层 */
export interface A26Flow { cols: string[][]; links: [number, number, number][] | [number, number, number][][] }
/** 原创正文里写到的东西：colors = [名字, 色值, 次数, 篇数]；clock 是 24 个钟点各自的 [页面, 标题, 作者, 原文写法]；years / zoo 是篇数 */
export interface A26InWorks { n: number; colors: [string, string, number, number][]; clock: [number, string, string, string][][]; years: Pair[]; /** 1900 年以前和 2099 年以后，按时段计篇数 */ eras?: [string, number][]; /** 写到最早和最晚年份的作品 */ ends?: (A26Work & { y: number })[]; zoo: [string, string, number][] }
export interface A26CoLayout { w: number; h: number; at: [number, number, number][] }
/** people：n 是合著篇数，d 是合作过的人数；edges = [人, 人, 一起写的篇数] */
export interface A26Coauthors {
  works: number; share: number
  people: (A26Person & { n: number; d: number })[]
  edges: [number, number, number][]
  wide: A26CoLayout; tall: A26CoLayout
  most: (A26Person & { n: number; works: number })[]
  duo: { n: number; people: A26Person[] }[]
  top: A26Work[]
}
/** 提到一个页面时要带上的信息；na 是超过 3 位作者时的总人数，sub 是 SCP 编号页的副标题 */
export interface A26Ref { title: string; wid: number; year: number; kind: string; authors: A26Person[]; na?: number; sub?: string }
/** hubs 是被链接的作品，nodes 是链接它们的新作 = [页面, 类别序号, 标题, 链接了哪几个 hub]；wide / tall 是横竖两套坐标 */
export interface A26Links {
  edges: number; citing: number
  hubs: (A26Ref & { n: number; new: boolean; label: string })[]
  nodes: [number, number, string, number[]][]
  wide: A26NetLayout; tall: A26NetLayout
}
export interface A26NetLayout { w: number; h: number; dot: number; hubs: [number, number, number][]; nodes: [number, number][] }
export interface A26TrendImg { asset: number; w: number; h: number; work: A26Work }
/** ratio 为 null 表示往年没有出现过 */
export interface A26TrendWord { word: string; docs: number; old: number; authors: number; ratio: number | null }
export interface A26Trending {
  cover: A26TrendWord & { img: A26TrendImg | null; strip: A26TrendImg[]; top: (A26Work & { n: number })[] }
  cards: (A26TrendWord & { note: string; img: A26TrendImg | null })[]
  places: A26TrendWord[]
  slang: (A26TrendWord & { q?: string; work?: A26Work })[]
  phrases: A26TrendWord[]
}
export type A26Feat = A26Work & { n: number; all?: A26Person[] }
/** 各类别自己的内容，见 scripts/annual2026/analysis/features.py */
export interface A26Features {
  monthTop: (A26Work & { m: number })[]
  /** 按类别的原创之最：汉字数、评论数、修改次数、合著人数 */
  feats: Record<string, Record<'longest' | 'discussed' | 'revised' | 'coauthors', A26Feat>>
  lengthByCat: Record<string, number>
  goi: { orgs: number; top: [string, number][]; rest: number }
  /** books = [典籍, 篇数, 作者数]；shelf 每篇一本 = [月, 汉字数, 典籍序号, 页面, 标题, 作者]，-1 翻译，-2 未归入典籍 */
  library: { books: [string, number, number][]; shelf: [number, number, number, number, string, string][] }
  scpTags: [string, number][]
  magazine: { title: string; n: number; wid: number; authors: A26Person[] } | null
  quotes: (A26Work & { q: string })[]
  gallery: (A26Work & { asset: number; w: number; h: number })[]
  photos?: (A26Work & { asset: number; w: number; h: number })[]
}
/** 补充数据，见 scripts/annual2026/analysis/extras.py */
export interface A26Extra {
  /** 新人第一次投票那天投过的页面；n 是人数，votes / down 是这个页面今年的全部票和 −1 */
  firstVotes: { voters: number; top: (A26Ref & { n: number; votes: number; down: number })[] }
  /** SCP-CN 编号段：old / new 是往年和今年占下的，reused 是今年发过不止一次的编号数 */
  slots: { start: number; old: number; new: number; empty: number; used: number; reused: number; top: { title: string; wid: number; n: number; live: number; lastLive: boolean } }
  /** 汉字数；bins 是原创 SCP 与故事按字数分档的评分中位数 */
  length: { orig: number; transl: number; longest: A26Length; shortest: A26Length; bins: { label: string; n: number; median: number }[]; rho: number; n: number }
  workDays: Pair
  wholePosts: [string, number][]
  emoji: [string, number][]
  hanPosts: number
  threads: { total: number; top: { title: string; n: number; people: number }[] }
  voteSpread: { half: number; one: number; voters: number }
}
export interface A26Length extends A26Ref { han: number; rating: number }

/** 关键词：作品按出现次数，评论按条数（同一条里重复只算一次）。wall = [词, 次数或条数, 篇数或人数] */
export interface A26SiteKw {
  works: { n: number; wall: [string, number, number][]; cats: { cat: string; n: number; words: [string, number][] }[] }
  posts: {
    people: number; posts: number
    /** byYear：每条评论提到它的比例 */
    top: { word: string; n: number; people: number; byYear: [number, number][] }
    wall: [string, number, number][]
    months: [string, number, number][][]
  }
}
/** 评论 items = [词, 条数]；作品与阅读 items = [词, 次数, 篇数] */
export interface A26UserKw {
  posts?: { n: number; items: [string, number][] }
  works?: { n: number; transl: boolean; items: [string, number, number][] }
  /** 今年投过票、没有删除的作品 */
  reads?: { n: number; items: [string, number, number][] }
}

export interface A26TopDay { day: number; votes: number; pages: number; published: number; title: string; wid: number; n: number; authors: A26Person[]; na?: number; sub?: string }

export interface A26Dist { p50: number; p90: number; n: number }

/** 与某个人的关系强度：n 是篇数 */
export interface A26Tie { name: string; wid: number; n: number; sim?: number }
export interface A26Person { name: string; wid: number | null }
/** 配图：[页面图片编号, 宽, 高] */
export type A26Img = [number, number, number]
/** 头像墙：[用户编号, 名字, +1 篇数] */
export type A26Wall = [number, string, number][]
export interface A26Work { title: string; wid: number; rating: number; kind: string; cat: string; authors: A26Person[]; na?: number; sub?: string; img?: A26Img }
export interface A26Category {
  label: string; n: number; orig: number; transl: number; median: number | null; mean: number | null
  monthly: [number, number][]
  top: A26Work[]
  authors: (A26Person & { works: number; rating: number })[]
  translators: (A26Person & { works: number; rating: number })[]
  objectClass?: [string, number][]
}

// 海报配色（参考设计稿）：整页纯色底 + 墨黑文字
export const PAL = {
  navy: '#1B2440', ink: '#0E0E0E', orange: '#F07B5A', white: '#FFFFFF',
  sky: '#5BBDE6', yellow: '#F2C94C', green: '#3FAE7E', violet: '#8C7CF0', pink: '#F29BC4', gray: '#BDBDBD'
} as const

// 类别色
export const CAT_COLORS: Record<string, string> = {
  scp: PAL.sky, tale: PAL.yellow, goi: PAL.violet, wanderers: PAL.green, art: PAL.pink, article: PAL.gray
}
export const CAT_ORDER = ['scp', 'tale', 'goi', 'wanderers', 'art', 'article']

export interface A26User {
  v: number
  year: number
  asOf: string
  wid: number
  name: string
  since: number | null
  /** 首次出现落在旧票集中记账的日子，真实时间可能更早 */
  sinceApprox?: boolean
  cal?: [number, number][]
  activeDays?: number
  streak?: number
  /** beat*：比多少比例的同类用户多（同类 = 今年该项 ≥1 的人） */
  beatDays?: number
  peak?: { day: number; n: number }
  votes?: {
    n: number; up: number; down: number; days: number
    orig?: number; transl?: number
    cats?: [string, number][]
    catsTotal?: number
    eras?: [string, number][]
    oldShare?: number; siteOldMedian?: number
    oldest?: A26Ref
    beat?: number
    /** 今年 +1 最多的作者（≥3 篇） */
    favAuthors?: A26Tie[]
    /** 投票最像的人：+1 作品集合的相似度，双方 +1 数量相差不超过 3 倍 */
    twin?: A26Tie
  }
  forum?: { posts: number; threads: number; firstResp: number; replies: number; topCat: string; topCatShare: number; peakHour: number; beat?: number; /** 直接回复 ≥3 次的人 */ talk?: A26Tie[] }
  edits?: { n: number; pages: number; maint: number; beat?: number }
  author?: {
    works: number; originals: number; translations: number; live: number
    supporters: number; supNewShare: number | null; citedBy: number
    top: { title: string; rating: number; wid: number; kind: string }[]
    /** 分数最高的原创，rk 是全年名次 */
    best?: { title: string; sub?: string; rating: number; wid: number; cat: string; rk: number; img?: A26Img }
    /** 原创正文的汉字数 */
    han?: number
    /** 最多 10 篇，按发表日期排列 */
    list?: { title: string; sub?: string; rating: number; wid: number; kind: string; cat: string; d: string; img?: A26Img }[]
    /** 今年给 TA 的作品投 +1 最多的人（≥3 篇） */
    fans?: A26Tie[]
    /** 投过 +1 的人，最多 90 位：前三位 +1 最多，其余换过头像的在前 */
    wall?: A26Wall
  }
  reencounter?: number
  /** 今年投过票、没有删除的作品：篇数、正文汉字数、发布当天就 +1 的高分原创 */
  read?: { n: number; han: number; nEarly?: number; early?: (A26Ref & { rating: number })[] }
  /** 各项从多到少的全站名次，并列取靠前的 */
  rk?: Partial<Record<'votes' | 'posts' | 'edits' | 'days' | 'han', number>>
  /** 第一次投票那天：pages 是投了几个页面，same 是第一天也投了它的其他人；approx 表示真实时间可能更早 */
  first?: { year: number; approx?: boolean; pages: number; top: (A26Ref & { rating: number; same: number; img?: A26Img })[] }
  /** 至少在 3 个年份里 +1 过、今年也 +1 了的作者；years = [年份, 篇数] */
  loyal?: (A26Tie & { years: Pair[] })[]
  /** 发布当天就来 +1 至少 3 次的读者；works 是今年的作品 [标题, 页面]，hits 是其中的序号 */
  dayOne?: { works: [string, number][]; readers: (A26Tie & { hits: number[] })[] }
  /** 往年发表的作品今年收到的 +1（不算自己投的） */
  oldWorks?: { n: number; people: number; pages: number; top: { title: string; wid: number; year: number; n: number }[]; wall?: A26Wall }
  /** 隔了一年以上又来：last 是上一条记录的日期 */
  back?: { last: string; days: number }
  kw?: A26UserKw
  newcomer?: { first: string; type: string | null; daysToPost?: number; daysToWork?: number; firstVote?: { pages: number; top: (A26Ref & { same: number })[] } }
}

const nf = new Intl.NumberFormat('en-US')

/** 1 万以上写成"34万""1.35万"（三位有效数字，十万以上两位） */
export function fmtWan(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(Number(x))) return '–'
  const n = Number(x)
  if (Math.abs(n) < 10000) return nf.format(Math.round(n))
  const w = n / 10000
  return `${Number(w.toPrecision(w >= 10 ? 2 : 3))}万`
}

export function fmtInt(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(Number(x))) return '–'
  return nf.format(Math.round(Number(x)))
}

export function fmtPct(x: number | null | undefined, digits = 1): string {
  if (x == null || !Number.isFinite(Number(x))) return '–'
  return `${(Number(x) * 100).toFixed(digits)}%`
}

export function fmtGrowth(a: number, b: number): string {
  if (!a) return '–'
  const g = (b - a) / a
  return `${g >= 0 ? '+' : '−'}${Math.abs(g * 100).toFixed(0)}%`
}

/** day index (0 = 2026-01-01) → 'M 月 D 日' */
export function dayLabel(start: string, idx: number): string {
  const d = new Date(`${start}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + idx)
  return `${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`
}

export function isoDay(start: string, idx: number): string {
  const d = new Date(`${start}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + idx)
  return d.toISOString().slice(0, 10)
}

export const FIRST_TYPE_LABEL: Record<string, string> = {
  vote: '一次投票',
  forum_post: '一条论坛发言',
  revision: '一次页面编辑',
  attribution: '一次署名'
}

export type A26TieBlock =
  | { ty: 'years'; cols: number[]; items: { p: A26Person; cells: number[] }[] }
  | { ty: 'came'; works: [string, number][]; items: { p: A26Person; hits: number[] }[] }

// ---------- 页面由"块"组成；每种块对应 Annual2026Block 里的一种画法 ----------
/** t2 是标题后面的副标题；to 是标题的链接，sTo 是小字的链接；av 是标题本人的头像，by 是小字里各位作者的头像 */
export interface A26Row { n: string; c?: string; t: string; t2?: string; to?: string; s?: string; sTo?: string; v: string; av?: A26Person; /** 两个人并列 */ avs?: A26Person[]; by?: A26Person[] }
export type A26Block = { lead?: boolean } & (
  | { ty: 'hero'; label: string; big?: string; unit?: string; sub?: string; chip?: string; mark?: string; markBg?: string; to?: string; text?: boolean; av?: A26Person; by?: A26Person[] }
  | { ty: 'h'; text: string; note?: string }
  | { ty: 'text'; text: string }
  | { ty: 'grid'; items: { v: string; u?: string; k: string; d?: string; dot?: string }[]; cols?: number; wcols?: number; size?: 's' | 'm' | 'l' }
  | { ty: 'panel'; k: string; v: string; u?: string; note?: string; to?: string; bg: string; fg: string }
  | { ty: 'line'; values: number[]; peak: number; tag: string; labels: string[]; marks?: number[] }
  | { ty: 'mirror'; items: { k: string; up: number; dn: number; c: string }[] }
  | { ty: 'vbars'; items: { v: number; c: string }[]; tagAt: number; tag: string; labels: string[]; ht?: number }
  | { ty: 'hbars'; items: { k: string; v: number; label: string; c: string }[]; max?: number }
  | { ty: 'list'; items: A26Row[] }
  | { ty: 'duo'; cells: { text: string; note?: string; items: A26Row[] }[] }
  /** 纵向时间轴：k 是日期或月份，x 是附带的一篇作品 */
  | { ty: 'vtl'; items: { k: string; t: string; t2?: string; to?: string; s?: string; sTo?: string; by?: A26Person[]; img?: string; v?: string; c?: string; x?: { k: string; t: string; to: string; v: string } }[] }
  /** fill：撑满容器，不按固定宽高比 */
  | { ty: 'tree'; items: { k: string; n: number; c: string; fg: string }[]; fill?: boolean }
  | { ty: 'bubbles'; items: { k: string; n: number }[] }
  | { ty: 'gallery'; cols?: number; items: { src: string; w: number; h: number; t: string; to: string; s: string; by?: A26Person[] }[] }
  /** 照片墙：按原比例排满每一行 */
  | { ty: 'photos'; items: { src: string; w: number; h: number; t: string; to: string; by?: A26Person[]; s?: string }[] }
  /** 头像墙：前 big 个放大，more 是没有列出的人数 */
  | { ty: 'avatars'; items: A26Person[]; big: number; more: number }
  /** wall 有值时用头像代替名字 */
  | { ty: 'feats'; items: { k: string; v: string; u: string; t: string; t2?: string; to: string; s?: string; by?: A26Person[]; wall?: A26Person[]; img?: string }[]; bg: string; fg: string }
  | { ty: 'poster'; k: string; v: string; t: string; t2?: string; to: string; s: string; by?: A26Person[]; img?: string; bg: string; fg: string; /** 占满整栏 */ full?: boolean }
  /** 流行词卡片：底图 + 大字，t / s 是图片所在的作品和作者 */
  | { ty: 'wcards'; items: { k: string; x: string; note: string; src?: string; pos?: string; t?: string; to?: string; s?: string; by?: A26Person[]; bg: string }[] }
  /** 例句：q 里的 k 加底色 */
  | { ty: 'chat'; items: { k: string; x: string; q?: string; t?: string; to?: string; s?: string; by?: A26Person[] }[] }
  | { ty: 'ratios'; items: { k: string; x: string; s: number }[] }
  | { ty: 'wall'; items: { k: string; n: number }[]; emoji?: boolean }
  | { ty: 'blanks' }
  | { ty: 'kwrows'; items: { k: string; c: string; words: string[] }[] }
  | { ty: 'dots'; items: string[]; px: number }
  | { ty: 'cal'; days: number[]; start: string; hi: number; color: string }
  | { ty: 'tokens'; items: { t: string; s: string; bg: string; fg: string }[] }
  | A26TieBlock
  | A26ChartBlock
)

/** Annual2026Chart 里的图形 */
type Share = { k: string; v: number; label: string; c: string }
export type A26ChartBlock =
  /** out：名字写在圆外，不要图例 */
  | { ty: 'pie'; items: Share[]; out?: boolean }
  | { ty: 'stream'; items: { k: string; c: string; v: number[] }[]; labels: string[]; ht?: number }
  | { ty: 'orbs'; items: { k: string; a: number; b: number; c: string }[]; aLabel: string; bLabel: string }
  | { ty: 'bend'; items: { k: string; v: number; label: string }[] }
  /** n 是纸的张数 */
  | { ty: 'sheets'; items: { k: string; n: number; label: string; c: string }[] }
  | { ty: 'spines'; items: { k: string; n: number; c: string }[] }
  | { ty: 'gauges'; items: Share[] }
  | { ty: 'says' | 'shelf'; items: { k: string; n: number }[] }
  | { ty: 'rings'; items: Share[] }
  | { ty: 'decades'; items: Pair[]; hi: number[]; eras?: [string, number][] }
  /** 竖着的折线；months 是每月第一天的序号，at 是要标出的日子 */
  | { ty: 'vline'; values: number[]; months: { k: number; i: number }[]; at: { i: number; label: string }[] }
  | { ty: 'zoo'; items: [string, string, number][] }
  | { ty: 'reps'; items: { k: string; icon?: string; works: A26Row[] }[] }

// ---------- 开场图：一页最前面的通栏大图，见 Annual2026Open ----------
export interface A26Head { k?: string; v: string; u?: string; txt?: boolean; s?: string; by?: A26Person[] }
export interface A26Tile { k: string; v: string; u?: string; s?: string; chip?: string; bg: string; fg: string; w: number; h?: number; mw?: number; av?: A26Person; parts?: { k: string; v: string; d?: string; n: number; bg: string; fg: string }[] }
export type A26Open = { bg: string; fg: string; head?: A26Head } & (
  /** 色块拼图：w / h 是桌面端占的列（共 12）和行，mw 是手机端占的列（共 2） */
  | { ty: 'bento'; rows: number; tiles: A26Tile[] }
  | { ty: 'slots'; start: number; slots: [number, number, number, number, string][]; subs: Record<string, string>; legend: { k: string; n?: number; c: string }[] }
  | { ty: 'bands'; items: { q: string; t: string; to: string; s: string; by: A26Person[]; bg: string; fg: string }[] }
  | { ty: 'tree'; items: { k: string; n: number; c: string; fg: string }[] }
  | { ty: 'books'; legend: { k: string; c: string }[]; months: { m: number; books: { h: number; c: string; to: string; t: string }[] }[] }
  | { ty: 'towers'; k: string; items: { t: string; to: string; v: string; n: number; by: A26Person[]; s: string; c: string }[] }
  | { ty: 'pile'; sets: number; stats: { k: string; v: string; u: string; t?: string; t2?: string; to?: string; s?: string; by?: A26Person[] }[] }
  | { ty: 'contests'; items: A26ContestCard[] }
  | { ty: 'kwic'; kwic: NonNullable<A26Site['kwic']> }
  | { ty: 'photo'; word: string; src: string; chip: string; credit: { t: string; to: string; s: string; by: A26Person[] }; strip: { src: string; t: string; to: string; s: string; by: A26Person[] }[] }
  | { ty: 'net'; net: A26Links }
  | { ty: 'sankey'; flow: A26Flow; names: string[][]; colors: string[][]; unit: string; heads?: string[]; facts?: { v: string; u: string; k: string }[] }
  | { ty: 'coauthors'; net: A26Coauthors }
  | { ty: 'skyline'; hours: A26InWorks['clock'] }
  | { ty: 'wheel'; items: Share[] }
  | { ty: 'clock'; hours: number[]; tag: string }
  | { ty: 'blocks'; blocks: A26Block[] }
)
export interface A26ContestCard { name: string; /** 主办方的说明图片 */ note?: { src: string; alt: string }; to?: string; from: string; till: string; n: string; s: string; c: string; img?: string; w?: number; h?: number; pos?: string; top?: { t: string; t2?: string; to: string; v: string; s: string; by: A26Person[] } }

export interface A26Page {
  id: string
  section: string
  title: string
  bg: string
  fg: string
  kind?: 'cover' | 'banner' | 'end'
  /** 整页一栏 */
  wide?: boolean
  /** 左栏单独的底色和文字色 */
  lc?: [string, string]
  /** 通栏开场图，排在数据前面 */
  open?: A26Open
  blocks: A26Block[]
}

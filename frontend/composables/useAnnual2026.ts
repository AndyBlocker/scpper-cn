// 2026 年度总结（演示版）的数据类型与格式化工具。
// 数据由离线脚本生成到 bff/data/annual-summary/2026/，经 BFF /annual-summary/:year/... 原样下发。

export type Pair = [number, number]

export interface A26Site {
  v: number
  year: number
  asOf: string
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
  cohorts: { label: string; votes: number; share: number }[]
  cohortRecentShare: number
  archive: {
    byYear: { year: number; votes: number }[]
    oldShare: number; oldShare2025: number; fiveYearShare: number
    evergreen: { title: string; year: number; votes: number; wid: number | null }[]
  }
  newcomers: {
    n: number; firstType: Record<string, number>; posted: number; wrote: number; daysToWork: number
    returned: number; returnedCi: Pair; returnedN: number; returned2025: number; returned2025Ci: Pair
  }
  forum: {
    response: { section: string; rate: number; ci: Pair; n: number; waitH: number }[]
    hours: number[]
    critique: { rate: number; waitH: number; unanswered: number }
  }
  contests: { tag: string; name?: string; entries: number; authors: number; first: string; last: string; median: number | null; top?: A26Work }[]
  contestStrata: { veteran: Pair; debut: Pair }
  firstWorks: {
    debutRate: number; debutCi: Pair; debutN: number; otherRate: number; otherCi: Pair; otherN: number
    debutAuthors: number; reposted: number
  }
  words: { word: string; label: string; authors: number; docs: number; ratio: number }[]
  cwWords: { word: string; authors: number }[]
  kw?: A26SiteKw
  citations: {
    citing: number; works: number
    classics: { title: string; n: number; year: number; wid: number | null }[]
    new: { title: string; n: number; wid: number | null }[]
  }
  maintenance: { maintainers: number; works: number }
  composition: { cat: string; label: string; orig: number; transl: number }[]
  categories: Record<string, A26Category>
  topWorks: { original: A26Work[]; translation: A26Work[] }
  mosaic: string
  extra?: A26Extra
  features?: A26Features
  userDist?: { activeDays: A26Dist | null; votes: A26Dist | null; posts: A26Dist | null; reencounterUsers: number; users: number }
}

export type A26Feat = A26Work & { n: number }
/** 各类别自己的内容，见 scripts/annual2026/analysis/features.py */
export interface A26Features {
  monthTop: (A26Work & { m: number })[]
  /** 按类别的原创之最：汉字数、评论数、修改次数、合著人数 */
  feats: Record<string, Record<'longest' | 'discussed' | 'revised' | 'coauthors', A26Feat>>
  lengthByCat: Record<string, number>
  goi: { orgs: number; top: [string, number][]; rest: number }
  /** books = [典籍, 篇数, 作者数]；shelf 每篇一本 = [月, 汉字数, 典籍序号]，-1 翻译，-2 未归入典籍 */
  library: { books: [string, number, number][]; shelf: [number, number, number][] }
  scpTags: [string, number][]
  magazine: { title: string; n: number; wid: number } | null
  quotes: (A26Work & { q: string })[]
  gallery: (A26Work & { asset: number; w: number; h: number })[]
  photos?: (A26Work & { asset: number; w: number; h: number })[]
}
/** 补充数据，见 scripts/annual2026/analysis/extras.py */
export interface A26Extra {
  /** 新人第一次投票那天投过的页面；n 是人数，votes / down 是这个页面今年的全部票和 −1 */
  firstVotes: { voters: number; top: { title: string; wid: number; year: number; n: number; votes: number; down: number }[] }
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
export interface A26Length { title: string; wid: number; han: number; rating: number }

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

export interface A26TopDay { day: number; votes: number; pages: number; published: number; title: string; wid: number; n: number }

export interface A26Dist { p50: number; p90: number; n: number }

/** 与某个人的关系强度：n 是篇数 */
export interface A26Tie { name: string; wid: number; n: number; sim?: number }
export interface A26Person { name: string; wid: number | null }
/** 配图：[页面图片编号, 宽, 高] */
export type A26Img = [number, number, number]
/** 头像墙：[用户编号, 名字, +1 篇数] */
export type A26Wall = [number, string, number][]
export interface A26Work { title: string; wid: number; rating: number; kind: string; cat: string; authors: A26Person[]; img?: A26Img }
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
    oldest?: { title: string; year: number; wid: number }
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
    /** 最多 10 篇，按发表日期排列 */
    list?: { title: string; rating: number; wid: number; kind: string; cat: string; d: string; img?: A26Img }[]
    /** 今年给 TA 的作品投 +1 最多的人（≥3 篇） */
    fans?: A26Tie[]
    /** 投过 +1 的人，最多 90 位：前三位 +1 最多，其余换过头像的在前 */
    wall?: A26Wall
  }
  reencounter?: number
  /** 往年发表的作品今年收到的 +1（不算自己投的） */
  oldWorks?: { n: number; people: number; pages: number; top: { title: string; wid: number; year: number; n: number }[]; wall?: A26Wall }
  /** 隔了一年以上又来：last 是上一条记录的日期 */
  back?: { last: string; days: number }
  kw?: A26UserKw
  newcomer?: { first: string; type: string | null; daysToPost?: number; daysToWork?: number; firstVote?: { pages: number; top: { title: string; wid: number; year: number; same: number }[] } }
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

// ---------- 页面由"块"组成；每种块对应 Annual2026Block 里的一种画法 ----------
/** to 是标题的链接，sTo 是小字的链接；av 是标题本人的头像，by 是小字里各位作者的头像 */
export interface A26Row { n: string; c?: string; t: string; to?: string; s?: string; sTo?: string; v: string; av?: A26Person; by?: A26Person[] }
export type A26Block = { lead?: boolean } & (
  | { ty: 'hero'; label: string; big?: string; unit?: string; sub?: string; chip?: string; mark?: string; markBg?: string; to?: string; text?: boolean; av?: A26Person; by?: A26Person[] }
  | { ty: 'h'; text: string; note?: string }
  | { ty: 'text'; text: string }
  | { ty: 'grid'; items: { v: string; u?: string; k: string; d?: string; dot?: string }[]; cols?: number; wcols?: number; size?: 's' | 'm' | 'l' }
  | { ty: 'panel'; k: string; v: string; u?: string; note?: string; to?: string; bg: string; fg: string }
  | { ty: 'line'; values: number[]; peak: number; tag: string; labels: string[]; marks?: number[] }
  | { ty: 'mirror'; items: { k: string; up: number; dn: number; c: string }[] }
  | { ty: 'vbars'; items: { v: number; c: string }[]; tagAt: number; tag: string; labels: string[]; ht?: number }
  | { ty: 'vstack'; items: { v: number; c: string }[][]; legend: { k: string; c: string }[]; tagAt: number; tag: string; labels: string[]; ht?: number }
  | { ty: 'hbars'; items: { k: string; v: number; label: string; c: string }[]; max?: number }
  | { ty: 'pairs'; items: { k: string; a: number; b: number; label: string; c: string }[]; aLabel: string; bLabel: string; max?: number }
  | { ty: 'stack'; items: { k: string; v: number; label: string; c: string }[] }
  | { ty: 'hundred'; items: { k: string; v: number; label: string; c: string }[] }
  | { ty: 'list'; items: A26Row[] }
  | { ty: 'duo'; cells: { text: string; note?: string; items: A26Row[] }[] }
  /** 纵向时间轴：k 是日期或月份，x 是附带的一篇作品 */
  | { ty: 'vtl'; items: { k: string; t: string; to?: string; s?: string; sTo?: string; by?: A26Person[]; img?: string; v?: string; c?: string; x?: { k: string; t: string; to: string; v: string } }[] }
  | { ty: 'quotes'; items: { q: string; t: string; to: string; s: string; by?: A26Person[] }[] }
  | { ty: 'tree'; items: { k: string; n: number; c: string; fg: string }[] }
  | { ty: 'bubbles'; items: { k: string; n: number }[] }
  | { ty: 'shelf'; rows: { k: string; books: { h: number; c: string }[] }[]; max: number; legend: { k: string; c: string }[] }
  | { ty: 'gallery'; items: { src: string; w: number; h: number; t: string; to: string; s: string; by?: A26Person[] }[] }
  /** 照片墙：按原比例排满每一行 */
  | { ty: 'photos'; items: { src: string; w: number; h: number; t: string; to: string }[] }
  /** 头像墙：前 big 个放大，more 是没有列出的人数 */
  | { ty: 'avatars'; items: A26Person[]; big: number; more: number }
  | { ty: 'feats'; items: { k: string; v: string; u: string; t: string; to: string; s?: string; by?: A26Person[]; img?: string }[]; bg: string; fg: string }
  | { ty: 'poster'; k: string; v: string; t: string; to: string; s: string; by?: A26Person[]; img?: string; bg: string; fg: string }
  | { ty: 'words'; items: { k: string; x: string; s: string }[] }
  | { ty: 'wall'; items: { k: string; n: number }[]; unit?: string }
  | { ty: 'blanks' }
  | { ty: 'kwrows'; items: { k: string; c: string; words: string[] }[] }
  | { ty: 'dots'; items: string[]; px: number }
  | { ty: 'cal'; days: number[]; start: string; hi: number; color: string }
  | { ty: 'tokens'; items: { t: string; s: string; bg: string; fg: string }[] }
)

export interface A26Page {
  id: string
  section: string
  title: string
  bg: string
  fg: string
  kind?: 'cover' | 'banner' | 'end'
  /** 整页一栏 */
  wide?: boolean
  blocks: A26Block[]
}

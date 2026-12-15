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
  calendar: { start: string; votes: number[]; voters: number[]; notes: Record<string, string> }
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
  contests: { tag: string; name?: string; entries: number; authors: number; first: string; last: string; median: number | null }[]
  contestStrata: { veteran: Pair; debut: Pair }
  firstWorks: {
    debutRate: number; debutCi: Pair; debutN: number; otherRate: number; otherCi: Pair; otherN: number
    debutAuthors: number; reposted: number
  }
  words: { word: string; label: string; authors: number; docs: number; ratio: number }[]
  cwWords: { word: string; authors: number }[]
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
}

export interface A26Person { name: string; wid: number | null }
export interface A26Work { title: string; wid: number; rating: number; kind: string; cat: string; authors: A26Person[] }
export interface A26Category {
  label: string; n: number; orig: number; transl: number; median: number | null; mean: number | null
  monthly: [number, number][]
  top: A26Work[]
  authors: (A26Person & { works: number; rating: number })[]
  translators: (A26Person & { works: number; rating: number })[]
  objectClass?: [string, number][]
}

// 类别色：深色背景下按 dataviz 校验器通过的相邻顺序排列（SCP 红、故事蓝、GoI 黄、流浪者青、艺术紫、文章品红）
export const CAT_COLORS: Record<string, string> = {
  scp: '#e66767', tale: '#3987e5', goi: '#c98500', wanderers: '#199e70', art: '#9085e9', article: '#d55181'
}
export const CAT_ORDER = ['scp', 'tale', 'goi', 'wanderers', 'art', 'article']

export interface A26User {
  v: number
  year: number
  asOf: string
  wid: number
  name: string
  since: number | null
  cal?: [number, number][]
  activeDays?: number
  streak?: number
  peak?: { day: number; n: number }
  votes?: {
    n: number; up: number; down: number; days: number
    orig?: number; transl?: number
    cats?: [string, number][]
    catsTotal?: number
    eras?: [string, number][]
    oldShare?: number; siteOldMedian?: number
    oldest?: { title: string; year: number; wid: number }
  }
  forum?: { posts: number; threads: number; firstResp: number; replies: number; topCat: string; topCatShare: number; peakHour: number }
  edits?: { n: number; pages: number; maint: number }
  author?: {
    works: number; originals: number; translations: number; live: number
    supporters: number; supNewShare: number | null; citedBy: number
    top: { title: string; rating: number; wid: number; kind: string }[]
  }
  reencounter?: number
  newcomer?: { first: string; type: string | null; daysToPost?: number; daysToWork?: number }
}

const nf = new Intl.NumberFormat('en-US')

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

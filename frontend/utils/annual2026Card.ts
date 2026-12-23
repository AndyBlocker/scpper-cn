import { encode } from 'uqr'
import type { A26Person, A26User } from '~/composables/useAnnual2026'
import { fmtInt } from '~/composables/useAnnual2026'

export type A26CardKey = 'all' | 'word' | 'read' | 'works' | 'people'

export interface A26CardEnv {
  /** 从 1 月 1 日起每天的活动数，长度是统计到的天数 */
  days: number[]
  /** 各项的总人数，用来把名次换成比例 */
  rankN: Record<string, number>
  /** 今年的原创总数 */
  originals: number
  url: string
  avatar: (wid: number | null) => Promise<HTMLImageElement | null>
  picture: (asset: number) => Promise<HTMLImageElement | null>
}

export const A26_CARD_W = 1080
export const A26_CARD_H = 1440

const W = A26_CARD_W
const H = A26_CARD_H
const M = 64
const FOOT = 170
const C = { navy: '#1B2440', ink: '#0E0E0E', orange: '#F07B5A', white: '#FFFFFF', sky: '#5BBDE6', yellow: '#F2C94C', green: '#3FAE7E', violet: '#8C7CF0', pink: '#F29BC4', sand: '#EFE6D6' }
const DISP = '"A26 Display", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
const NUM = '"A26 Inter", "A26 Display", "Noto Sans SC", "PingFang SC", sans-serif'
/** 《三体》三部曲 88.1 万字，一套三本 */
const SANTI = 881000

// ---------- 数据 ----------
type Word = { k: string; n: number; d?: number }
interface WordSet { label: string; words: Word[]; sub: string }

/** 关键词的来源：先看写的，再看说的，最后看读的 */
function wordsOf(u: A26User): WordSet | null {
  const sort = <T extends [string, number, ...number[]]>(a?: T[]) => [...(a || [])].sort((x, y) => y[1] - x[1])
  const w = sort(u.kw?.works?.items)
  if (w[0]) return { label: '作品关键词', words: w.map(x => ({ k: x[0], n: x[1] })), sub: w[0][2] > 1 ? `在 ${fmtInt(w[0][2])} 篇作品里写了 ${fmtInt(w[0][1])} 次` : `在作品里写了 ${fmtInt(w[0][1])} 次` }
  const p = sort(u.kw?.posts?.items)
  if (p[0]) return { label: '评论关键词', words: p.map(x => ({ k: x[0], n: x[1] })), sub: `${fmtInt(p[0][1])} 条评论提到` }
  const r = sort(u.kw?.reads?.items)
  if (r[0]) return { label: '阅读关键词', words: r.map(x => ({ k: x[0], n: x[1] })), sub: r[0][2] > 1 ? `在 ${fmtInt(r[0][2])} 篇投过票的作品里出现` : '在投过票的作品里出现' }
  return null
}

/** 前 100 名写名次，其余超过七成时写比例 */
function rankText(rk: number | undefined, n: number | undefined, who: string): string {
  if (!rk || !n) return ''
  if (rk <= 100) return `全站第 ${rk} 名`
  const x = 1 - rk / n
  return x < 0.7 ? '' : `超过 ${x >= 0.99 ? (Math.floor(x * 1000) / 10).toFixed(1) : Math.floor(x * 100)}% 的${who}`
}

const signed = (n: number) => (n > 0 ? `+${fmtInt(n)}` : n < 0 ? `−${fmtInt(-n)}` : '0')
/** 字数：[数字, 单位] */
const chars = (n: number): [string, string] => (n >= 1e5 ? [fmtInt(n / 1e4), '万字'] : n >= 1e4 ? [(n / 1e4).toFixed(1), '万字'] : [fmtInt(n), '字'])
const santi = (n: number) => (n >= SANTI * 0.95 ? `约等于 ${n / SANTI >= 10 ? Math.round(n / SANTI) : Number((n / SANTI).toFixed(1))} 套《三体》三部曲` : '')
/** 折合多少本《三体》（一套三本） */
const booksOf = (u: A26User) => Math.round((u.read?.han || 0) / SANTI * 3)
const earlyOf = (u: A26User) => (u.read?.early || []).filter(x => x.rating >= 30)

export function annual2026Cards(u: A26User): { key: A26CardKey; label: string }[] {
  const out: { key: A26CardKey; label: string }[] = [{ key: 'all', label: '总览' }]
  if (wordsOf(u)) out.push({ key: 'word', label: '关键词' })
  if (u.author?.top.length) out.push({ key: 'works', label: '作品' })
  if (u.read && (booksOf(u) >= 1 || earlyOf(u).length)) out.push({ key: 'read', label: '阅读' })
  if (u.votes?.twin || u.votes?.favAuthors?.length || u.author?.fans?.length) out.push({ key: 'people', label: '同好' })
  return out
}

/** 把标题切成可以换行的小段：词不拆开，标点和连字符跟着前后的字 */
function pieces(t: string): string[] {
  const seg = 'Segmenter' in Intl ? Array.from(new Intl.Segmenter('zh', { granularity: 'word' }).segment(t), x => x.segment) : t.match(/[A-Za-z0-9.'_]+|[\s\S]/gu) || []
  const out: string[] = []
  for (const x of seg) {
    const last = out[out.length - 1]
    if (last && (/^[，。、！？：；）》」』】”’…)\-—·,.!?:]/.test(x) || /[“‘「『《【（(\-·]$/.test(last))) out[out.length - 1] = last + x
    else out.push(x)
  }
  return out
}

// ---------- 画笔 ----------
type Kind = 'num' | 'disp' | 'small'
interface TextOpt { size: number; min?: number; max?: number; kind?: Kind; color?: string; align?: CanvasTextAlign; alpha?: number }

function brush(ctx: CanvasRenderingContext2D) {
  const font = (size: number, kind: Kind) => { ctx.font = `${kind === 'small' ? 700 : 900} ${size}px ${kind === 'num' ? NUM : DISP}` }
  const width = (t: string, size: number, kind: Kind = 'disp') => { font(size, kind); return ctx.measureText(t).width }
  /** 放得下的最大字号 */
  const fit = (t: string, max: number, size: number, min: number, kind: Kind = 'disp') => Math.max(min, Math.min(size, size * max / Math.max(1, width(t, size, kind))))
  const clip = (t: string, max: number, size: number, kind: Kind) => {
    if (width(t, size, kind) <= max) return t
    const a = Array.from(t)
    while (a.length > 1 && width(`${a.join('')}…`, size, kind) > max) a.pop()
    return `${a.join('').trimEnd()}…`
  }
  const rect = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h) }
  /** y 是基线；返回画出来的宽度 */
  function text(t: string, x: number, y: number, o: TextOpt): number {
    const kind = o.kind || 'disp'
    const size = o.max ? fit(t, o.max, o.size, o.min || o.size, kind) : o.size
    const s = o.max ? clip(t, o.max, size, kind) : t
    font(size, kind)
    ctx.fillStyle = o.color || C.ink
    ctx.globalAlpha = o.alpha ?? 1
    ctx.textAlign = o.align || 'left'
    ctx.fillText(s, x, y)
    ctx.globalAlpha = 1
    ctx.textAlign = 'left'
    return ctx.measureText(s).width
  }
  /** 数字 + 小单位，同一条基线 */
  function big(v: string, unit: string, x: number, y: number, max: number, size: number, color: string = C.ink) {
    const k = unit ? 0.36 : 0
    const w = width(v, 100, 'num') + (unit ? width(unit, 100 * k) + 10 : 0)
    const s = Math.min(size, 100 * max / w)
    const a = text(v, x, y, { size: s, kind: 'num', color })
    if (unit) text(unit, x + a + s * 0.1, y, { size: s * k, color })
    return s
  }
  /** 按词折行；放不下的部分用省略号 */
  function lines(t: string, max: number, size: number, n: number, kind: Kind = 'disp'): string[] {
    const parts = pieces(t)
    const out: string[] = ['']
    for (const [i, p] of parts.entries()) {
      const cur = out[out.length - 1]!
      if (!cur || width(cur + p, size, kind) <= max ) { out[out.length - 1] = cur + p; continue }
      if (out.length === n) { out[n - 1] = clip(cur + parts.slice(i).join(''), max, size, kind); return out }
      out.push(p.trimStart())
    }
    return out.map(l => clip(l, max, size, kind))
  }
  /** 在给定行数内找最大字号 */
  function block(t: string, x: number, y: number, max: number, h: number, o: { size: number; min: number; n: number; color?: string; mid?: boolean; dry?: boolean }) {
    let size = o.size
    let ls = lines(t, max, size, o.n)
    while (size > o.min && (ls.some(l => l.endsWith('…')) || ls.length * size * 1.18 > h)) { size -= 2; ls = lines(t, max, size, o.n) }
    const used = ls.length * size * 1.18
    if (o.mid) y += (h - used) / 2
    if (!o.dry) ls.forEach((l, i) => text(l, x, y + size * 0.95 + i * size * 1.18, { size, color: o.color }))
    return used
  }
  function cover(img: HTMLImageElement, x: number, y: number, w: number, h: number) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const sw = w / s
    const sh = h / s
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) * 0.35, sw, sh, x, y, w, h)
  }
  function face(img: HTMLImageElement | null | undefined, name: string, cx: number, cy: number, r: number, ring: string = C.white, bw = 4) {
    ctx.save()
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = ring; ctx.fill()
    ctx.beginPath(); ctx.arc(cx, cy, r - bw, 0, Math.PI * 2); ctx.clip()
    if (img) cover(img, cx - r, cy - r, r * 2, r * 2)
    else { rect(cx - r, cy - r, r * 2, r * 2, C.navy); text(Array.from(name)[0] || '', cx, cy + r * 0.36, { size: r, color: C.white, align: 'center' }) }
    ctx.restore()
  }
  function qr(t: string, x: number, y: number, size: number) {
    const { data, size: n } = encode(t, { ecc: 'M', border: 2 })
    rect(x, y, size, size, C.white)
    const k = size / n
    ctx.fillStyle = C.ink
    data.forEach((row, j) => row.forEach((on, i) => { if (on) ctx.fillRect(Math.floor(x + i * k), Math.floor(y + j * k), Math.ceil(k), Math.ceil(k)) }))
  }
  return { ctx, width, fit, rect, text, big, lines, block, cover, face, qr }
}
type Brush = ReturnType<typeof brush>

/** 顶上一行：头像、名字、年份 */
function head(b: Brush, u: A26User, img: HTMLImageElement | null, fg: string) {
  b.face(img, u.name, M + 46, 90, 46, fg)
  const y = b.width('2026', 84, 'num')
  b.text(u.name, M + 116, 110, { size: 56, min: 30, max: W - M * 2 - 116 - y - 36, color: fg })
  b.text('2026', W - M, 120, { size: 84, kind: 'num', color: fg, align: 'right' })
}
/** 底部：站名、网址、二维码 */
function foot(b: Brush, url: string, fg: string) {
  const y = H - FOOT
  b.text('SCP 中文站 2026 年度总结', M, y + 80, { size: 36, color: fg })
  b.text(url.replace(/^https?:\/\//, ''), M, y + 122, { size: 25, kind: 'small', color: fg, alpha: 0.8, max: W - M * 2 - 160, min: 18 })
  b.qr(url, W - M - 126, y + 18, 126)
}

interface Tile { k: string; v: string; u?: string; s?: string; av?: A26Person; long?: boolean }
const TILES: [string, string][] = [[C.sky, C.ink], [C.orange, C.ink], [C.pink, C.ink], [C.green, C.ink]]

function tilesOf(u: A26User, e: A26CardEnv): Tile[] {
  const v = u.votes
  const best = u.author?.best
  const tr = !best ? u.author?.top[0] : undefined
  const fav = v?.favAuthors?.[0]
  const ea = earlyOf(u)[0]
  const rk = u.rk || {}
  const list: (Tile | false | undefined | null | 0)[] = [
    best && { k: '今年最高分的原创', v: best.sub || best.title, s: `${signed(best.rating)}${best.rk <= 300 ? `，全年第 ${best.rk} 名` : ''}`, long: true },
    tr && { k: '今年最高分的翻译', v: tr.title, s: signed(tr.rating), long: true },
    v && { k: '投票', v: fmtInt(v.n), u: '票', s: rankText(rk.votes, e.rankN.votes, '投票者') },
    v?.twin && { k: '投票最像的人', v: v.twin.name, av: v.twin, s: `都 +1 过 ${fmtInt(v.twin.n)} 篇` },
    fav && { k: '+1 最多的作者', v: fav.name, av: fav, s: `${fmtInt(fav.n)} 篇` },
    !u.newcomer && u.first?.pages === 1 && { k: '第一次投票的作品', v: u.first.top[0]!.sub || u.first.top[0]!.title, s: `${u.first.year} 年${u.first.approx ? '或更早' : ''}`, long: true },
    u.read && u.read.han >= 20000 && { k: '投过票的作品', v: chars(u.read.han)[0], u: chars(u.read.han)[1], s: santi(u.read.han) || `${fmtInt(u.read.n)} 篇` },
    ea && { k: '发布当天就 +1', v: ea.sub || ea.title, s: `现在 ${signed(ea.rating)}`, long: true },
    u.forum && { k: '发帖', v: fmtInt(u.forum.posts), u: '帖', s: rankText(rk.posts, e.rankN.posts, '发帖者') },
    u.edits && { k: '编辑', v: fmtInt(u.edits.n), u: '次', s: rankText(rk.edits, e.rankN.edits, '编辑者') },
    u.newcomer ? { k: '加入网站', v: `${Number(u.newcomer.first.slice(5, 7))} 月 ${Number(u.newcomer.first.slice(8))} 日` } : u.since && { k: u.sinceApprox ? '加入年份（或更早）' : '加入年份', v: String(u.since) }
  ]
  return list.filter((x): x is Tile => !!x).slice(0, 4)
}

function drawTile(b: Brush, t: Tile, x: number, y: number, w: number, h: number, bg: string, fg: string, img?: HTMLImageElement | null) {
  const p = x === 0 ? M : 36
  const iw = w - p - (x + w >= W ? M : 32)
  b.rect(x, y, w, h, bg)
  b.text(t.k, x + p, y + 54, { size: 28, color: fg, max: iw, min: 20 })
  const sub = t.s ? 44 : 0
  if (t.av) {
    const top = y + 74
    const r = Math.min(58, (h - 74 - sub - 38) / 2)
    b.face(img, t.v, x + p + r, top + r, r)
    b.block(t.v, x + p + r * 2 + 20, top, iw - r * 2 - 20, r * 2, { size: 50, min: 24, n: 2, color: fg, mid: true })
  } else if (t.long) b.block(t.v, x + p, y + 78, iw, h - 78 - sub - 26, { size: h > 300 ? 84 : 58, min: 26, n: h > 300 ? 3 : 2, color: fg })
  else b.big(t.v, t.u || '', x + p, y + h - 40 - sub * 1.25, iw, Math.min((h - 74 - sub - 40) * 1.24, 210), fg)
  if (t.s) b.text(t.s, x + p, y + h - 30, { size: 28, min: 18, max: iw, color: fg })
}

/** 总览：上面一个关键词，中间四格，下面是全年的活动 */
async function drawAll(b: Brush, u: A26User, e: A26CardEnv, me: HTMLImageElement | null) {
  const tiles = tilesOf(u, e)
  const faces = await Promise.all(tiles.map(t => (t.av ? e.avatar(t.av.wid) : null)))
  const ws = wordsOf(u)
  b.rect(0, 0, W, H, C.ink)
  head(b, u, me, C.white)
  const cal = 262
  let y = 178
  const end = H - FOOT - cal
  if (ws) {
    const h = tiles.length > 2 ? 338 : 480
    b.rect(0, y, W, h, C.yellow)
    b.text('年度关键词', M, y + 58, { size: 30 })
    const w = ws.words[0]!.k
    const s = b.fit(w, W - M * 2, h * 0.68, 60)
    const tail = /[gjpqyQ,_]/.test(w) ? s * 0.13 : 0 // 字母伸到基线下面的部分
    const ww = b.text(w, M - s * 0.04, y + h - 40 - tail - (h * 0.68 - s) * 0.25, { size: s, max: W - M * 2, min: 60 })
    const side = W - M * 2 - ww - 60
    if (side > 170) ws.words.slice(1).filter(x => b.width(x.k, 38) <= side).slice(0, 4).forEach((x, i, a) => b.text(x.k, W - M, y + h - 50 - (a.length - 1 - i) * 66, { size: 50, min: 26, max: side, align: 'right' }))
    y += h
  }
  const rows = tiles.length === 3 ? [1, 2] : tiles.length <= 1 ? tiles.map(() => 1) : tiles.length === 2 ? (ws ? [2] : [1, 1]) : [2, 2]
  const rh = rows.length ? (end - y) / rows.length : 0
  let i = 0
  for (const n of rows) {
    for (let k = 0; k < n; k++, i++) drawTile(b, tiles[i]!, k * W / n, y, W / n, rh, TILES[i]![0], TILES[i]![1], faces[i])
    y += rh
  }
  // 一列一周，颜色越深当天活动越多
  y = end
  b.rect(0, y, W, cal, C.navy)
  const max = Math.max(1, ...e.days)
  b.text(`活跃 ${fmtInt(u.activeDays || 0)} 天`, M, y + 54, { size: 30, color: C.white })
  const rt = rankText(u.rk?.days, e.rankN.days, '用户')
  if (rt) b.text(rt, W - M, y + 54, { size: 28, color: C.white, align: 'right' })
  const first = 3 // 2026 年 1 月 1 日是星期四，周一起算
  const cols = 53
  const cw = (W - M * 2) / cols
  const cy = y + 84
  for (let d = 0; d < 365; d++) {
    const n = e.days[d]
    const at = d + first
    b.ctx.globalAlpha = n ? 0.45 + 0.55 * Math.sqrt(n / max) : d < e.days.length ? 0.16 : 0.07
    b.rect(M + Math.floor(at / 7) * cw, cy + (at % 7) * cw * 1.18, cw - 3.4, cw * 1.18 - 3.4, n ? C.yellow : C.white)
  }
  b.ctx.globalAlpha = 1
  foot(b, e.url, C.white)
}

/** 一个超大的词，下面是其他词 */
function drawWord(b: Brush, u: A26User, e: A26CardEnv, me: HTMLImageElement | null) {
  const ws = wordsOf(u)!
  b.rect(0, 0, W, H, C.yellow)
  head(b, u, me, C.ink)
  const top = ws.words[0]!.k
  b.text(ws.label, M, 268, { size: 44 })
  const s = b.fit(top, W - M * 2, 460, 70)
  const base = 290 + Math.max(s, 220) * 0.94
  b.text(top, M - s * 0.04, base, { size: s, max: W - M * 2, min: 70 })
  const sy = base + s * 0.13 + 58
  b.text(ws.sub, M, sy, { size: 34, max: W - M * 2, min: 22 })
  const y0 = sy + 44
  b.rect(0, y0, W, H - y0, C.ink)
  // 其他词：字号按次数递减，一行放不下就换行，超出底部就停
  const rest = ws.words.slice(1, 16)
  const m = Math.sqrt(rest[0]?.n || 1)
  const hue = [C.white, C.sky, C.pink, C.yellow, C.green, C.orange]
  const area = H - FOOT - y0 - 44
  let k = 1.25
  let place: { t: string; x: number; y: number; s: number; c: string }[] = []
  for (; k > 0.4; k -= 0.05) {
    place = []
    let x = M
    let y = y0 + 44
    let rowH = 0
    for (const [i, w] of rest.entries()) {
      const fs = (44 + 72 * Math.sqrt(w.n) / m) * k
      const tw = b.width(w.k, fs)
      if (x > M && x + tw > W - M) { x = M; y += rowH * 1.16; rowH = 0 }
      rowH = Math.max(rowH, fs)
      place.push({ t: w.k, x, y: y + rowH * 0.9, s: fs, c: hue[i % hue.length]! })
      x += tw + 30 * k
    }
    if (y + rowH * 1.16 <= y0 + 44 + area) break
  }
  for (const p of place) b.text(p.t, p.x, p.y, { size: p.s, color: p.c, max: W - M * 2, min: 20 })
  foot(b, e.url, C.white)
}

/** 投过票的作品有多少字，换成几套《三体》 */
function drawRead(b: Brush, u: A26User, e: A26CardEnv, me: HTMLImageElement | null) {
  const r = u.read!
  const [v, unit] = chars(r.han)
  const ea = earlyOf(u).slice(0, 3)
  b.rect(0, 0, W, H, C.orange)
  head(b, u, me, C.ink)
  b.text(`投过票的 ${fmtInt(r.n)} 篇作品`, M, 268, { size: 44, max: W - M * 2, min: 30 })
  const s = b.big(v, unit, M - 6, 540, W - M * 2, 300)
  const st = santi(r.han)
  const line = [st, rankText(u.rk?.han, e.rankN.han, '投票者')].filter(Boolean)
  let y = 540 + s * 0.17 + 50
  if (line.length) { b.text(line[0]!, M, y, { size: 36, max: W - M * 2, min: 24 }); y += 50 }
  if (line[1]) { b.text(line[1], M, y, { size: 36, max: W - M * 2, min: 24 }); y += 50 }
  const listH = ea.length ? 84 + ea.length * 92 + 24 : 0 // 没有就整张都给书堆
  const bottom = H - FOOT - listH
  // 书堆：每三本一套。本数少时一摞占满整行，本数多时分成几摞、书变薄
  const books = Math.min(420, booksOf(u))
  const area = bottom - y + 6
  if (books >= 1 && area > 60) {
    const cols = books <= 7 ? 1 : books <= 20 ? 2 : books <= 42 ? 3 : 6
    const gapX = 20
    const cw = (W - M * 2 - gapX * (cols - 1)) / cols
    const per = Math.ceil(books / cols)
    const bh = Math.min(cols > 1 ? 60 : ea.length ? 104 : 190, area / per)
    const look: [string, string, string][] = [['三体', C.ink, C.white], ['黑暗森林', C.yellow, C.ink], ['死神永生', C.white, C.ink]]
    for (let i = 0; i < books; i++) {
      const c = Math.floor(i / per)
      const slack = cw * 0.07
      const w = cw - slack * (0.35 + ((i * 5) % 9) / 14)
      const x = M + c * (cw + gapX) + (cw - w) * (((i * 7) % 11) / 10)
      const by = bottom - ((i % per) + 1) * bh
      const [t, bg, fg] = look[i % 3]!
      const line = bh > 20 ? 3 : 1.5
      b.rect(x, by, w, bh, C.ink)
      b.rect(x + line, by + line, w - line * 2, bh - line * (i % per ? 1 : 2), bg)
      if (bh >= 26) b.text(t, x + bh * 0.4, by + bh * 0.68, { size: bh * 0.5, color: fg })
    }
  }
  if (ea.length) {
    b.rect(0, bottom, W, listH, C.sand)
    b.text('发布当天就 +1 的作品', M, bottom + 60, { size: 32 })
    ea.forEach((w, i) => {
      const ly = bottom + 84 + i * 92
      const rw = b.text(signed(w.rating), W - M, ly + 58, { size: 44, kind: 'num', align: 'right' })
      const t = w.sub || w.title
      b.text(t, M, ly + 42, { size: 36, min: 26, max: W - M * 2 - rw - 40 })
      b.text(w.authors.map(a => a.name).join('、'), M, ly + 76, { size: 24, kind: 'small', max: W - M * 2 - rw - 40, min: 24, alpha: 0.75 })
    })
  }
  b.rect(0, H - FOOT, W, FOOT, C.ink)
  foot(b, e.url, C.white)
}

/** 最高分的作品，下面是投过 +1 的人 */
async function drawWorks(b: Brush, u: A26User, e: A26CardEnv, me: HTMLImageElement | null) {
  const a = u.author!
  const best = a.best
  const w = best || a.top[0]!
  const wall = (a.wall || []).slice(0, 24)
  const [img, ...faces] = await Promise.all([best?.img ? e.picture(best.img[0]) : null, ...wall.map(x => e.avatar(x[0]))])
  b.rect(0, 0, W, H, C.green)
  head(b, u, me, C.ink)
  let y = 178
  if (img) { b.cover(img, 0, y, W, 430); y += 430 }
  const facts = [[fmtInt(a.works), '篇', '发表作品'], a.han ? [...chars(a.han), '原创字数'] : null, a.supporters ? [fmtInt(a.supporters), '', '投过 +1 的人'] : null].filter((x): x is string[] => !!x)
  const fh = 190
  const wh = wall.length >= 6 ? (wall.length > 12 ? 196 : 112) : 0
  const bottom = H - FOOT - fh - wh
  const sub = best?.sub ? 52 : 0
  const avail = bottom - y
  const t = best?.sub || w.title
  const others = [...(a.list || [])].filter(x => x.wid !== w.wid).sort((p, q) => q.rating - p.rating)
  const opt = { size: img ? 96 : 150, min: 34, n: img ? 2 : 3 }
  const th = b.block(t, 0, 0, W - M * 2, img ? avail - 96 - sub - 150 : Math.min(390, avail - 96 - sub - 150), { ...opt, dry: true })
  const used = 84 + sub + th + 150
  const rows = img ? 0 : Math.min(others.length, 4, Math.floor((avail - used - 40) / 76))
  y += Math.max(0, (avail - used - (rows > 0 ? rows * 76 + 40 : 0)) / 2)
  b.text(best ? '今年最高分的原创' : '今年最高分的翻译', M, y + 58, { size: 32 })
  if (sub) b.text(w.title, M, y + 112, { size: 40, max: W - M * 2, min: 26 })
  b.block(t, M, y + 76 + sub, W - M * 2, img ? avail - 96 - sub - 150 : Math.min(390, avail - 96 - sub - 150), opt)
  y += 84 + sub + th
  const sw = b.text(signed(w.rating), M, y + 108, { size: 116, kind: 'num' })
  if (best && best.rk <= 500) b.text(`今年 ${fmtInt(e.originals)} 篇原创里第 ${fmtInt(best.rk)} 名`, M + sw + 28, y + 102, { size: 36, max: W - M * 2 - sw - 28, min: 22 })
  y += 150 + 24
  for (const x of others.slice(0, Math.max(0, rows))) {
    b.rect(M, y, W - M * 2, 3, C.ink)
    const rw = b.text(signed(x.rating), W - M, y + 54, { size: 38, kind: 'num', align: 'right' })
    b.text(x.sub || x.title, M, y + 52, { size: 34, min: 24, max: W - M * 2 - rw - 40 })
    y += 76
  }
  b.rect(0, bottom, W, fh, C.sand)
  facts.forEach((f, i) => {
    const cw = (W - M * 2) / facts.length
    b.text(f[2]!, M + i * cw, bottom + 56, { size: 28 })
    b.big(f[0]!, f[1]!, M + i * cw - 3, bottom + 146, cw - 30, 88)
  })
  if (wh) {
    b.rect(0, bottom + fh, W, wh, C.navy)
    const cw = (W - M * 2) / 12
    wall.forEach((x, i) => b.face(faces[i], x[1], M + cw * (i % 12 + 0.5), bottom + fh + 56 + Math.floor(i / 12) * 84, 35, C.white, 2))
  }
  b.rect(0, H - FOOT, W, FOOT, C.ink)
  foot(b, e.url, C.white)
}

/** 投票最像的人，下面是常 +1 的作者和读者 */
async function drawPeople(b: Brush, u: A26User, e: A26CardEnv, me: HTMLImageElement | null) {
  const favs = u.votes?.favAuthors || []
  const fans = u.author?.fans || []
  const twin = u.votes?.twin
  const main = twin
    ? { k: '投票最像的人', p: twin, s: `都 +1 过 ${fmtInt(twin.n)} 篇作品` }
    : favs[0]
      ? { k: '+1 最多的作者', p: favs[0], s: `+1 了 ${fmtInt(favs[0].n)} 篇作品` }
      : { k: '最常来 +1 的读者', p: fans[0]!, s: `+1 了 ${fmtInt(fans[0]!.n)} 篇作品` }
  const cols = [
    { k: '+1 最多的作者', p: twin ? favs : [] },
    { k: '最常来 +1 的读者', p: twin || favs[0] ? fans : [] }
  ].filter(x => x.p.length)
  const [mi, ...fi] = await Promise.all([main.p, ...cols.flatMap(c => c.p)].map(p => e.avatar(p.wid)))
  b.rect(0, 0, W, H, C.pink)
  head(b, u, me, C.ink)
  const rows = Math.max(0, ...cols.map(c => c.p.length))
  const lh = rows ? 104 + rows * 100 + 16 : 0
  const bottom = H - FOOT - lh
  const r = Math.min(rows ? 176 : 250, (bottom - 178 - 376) / 2)
  const cy = 178 + Math.max(20, (bottom - 178 - r * 2 - 356) / 2) + r
  b.face(me, u.name, W / 2 - r * 0.82, cy, r, C.white, 10)
  b.face(mi, main.p.name, W / 2 + r * 0.82, cy, r, C.ink, 10)
  const ty = cy + r
  b.text(main.k, W / 2, ty + 76, { size: 40, align: 'center' })
  const s = b.fit(main.p.name, W - M * 2, 120, 44)
  b.text(main.p.name, W / 2, ty + 100 + s * 0.86, { size: s, max: W - M * 2, min: 44, align: 'center' })
  b.text(main.s, W / 2, ty + 100 + s * 1.12 + 56, { size: 36, align: 'center' })
  let k = 0
  cols.forEach((c, i) => {
    const w = W / cols.length
    const x = i * w
    const p = i === 0 ? M : 40
    b.rect(x, bottom, w, lh, i === 0 ? C.yellow : C.sky)
    b.text(c.k, x + p, bottom + 66, { size: 34 })
    c.p.forEach((q, j) => {
      const y = bottom + 104 + j * 100 + 40
      b.face(fi[k++], q.name, x + p + 38, y, 38, C.ink, 3)
      const nw = b.text(fmtInt(q.n), x + w - (i === cols.length - 1 ? M : 32), y + 15, { size: 42, kind: 'num', align: 'right' })
      b.text(q.name, x + p + 94, y + 13, { size: 36, min: 22, max: w - p - 94 - nw - (i === cols.length - 1 ? M : 32) - 20 })
    })
  })
  b.rect(0, H - FOOT, W, FOOT, C.ink)
  foot(b, e.url, C.white)
}

/** 画出一张，返回 PNG */
export async function annual2026Card(key: A26CardKey, u: A26User, e: A26CardEnv): Promise<Blob | null> {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const ctx = cv.getContext('2d')
  if (!ctx) return null
  // canvas 不会自动触发字体下载，先把会用到的字报给浏览器
  const used = JSON.stringify([u.name, u.kw, u.read, u.author?.best, u.author?.top, u.votes?.favAuthors, u.votes?.twin, u.author?.fans]) + '年度关键词总结中文站作品评论阅读最多的者像人投票过都篇万字约等于套三体部曲黑暗森林死神永生发布当天就现在今年高分原创翻译表读来常活跃全第名超用户编辑帖次加入网月日份或更早里写了条提到出现在排'
  await Promise.allSettled([document.fonts.load('900 100px "A26 Inter"', '0123456789+−,.%'), document.fonts.load('900 100px "A26 Display"', used)])
  const me = await e.avatar(u.wid)
  const b = brush(ctx)
  if (key === 'word') drawWord(b, u, e, me)
  else if (key === 'read') drawRead(b, u, e, me)
  else if (key === 'works') await drawWorks(b, u, e, me)
  else if (key === 'people') await drawPeople(b, u, e, me)
  else await drawAll(b, u, e, me)
  return new Promise(res => cv.toBlob(res, 'image/png'))
}

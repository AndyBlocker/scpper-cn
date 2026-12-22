export interface A26CardStat {
  k: string
  v: string
  u?: string
}

export interface A26CardData {
  name: string
  since: string
  days: number[]
  peak: number
  activeDays: number
  stats: A26CardStat[]
  line: { k: string; v: string } | null
  /** 关键词，没有就不画这一行 */
  words: string[]
  url: string
  avatar?: HTMLImageElement | null
}

export const A26_CARD_W = 1080
export const A26_CARD_H = 1440

type TextKind = 'number' | 'heading' | 'small'

interface TextBounds {
  left: number
  ascent: number
  width: number
  height: number
}

interface FittedText {
  text: string
  size: number
  bounds: TextBounds
}

const COLORS = {
  navy: '#1B2440',
  ink: '#0E0E0E',
  orange: '#F07B5A',
  white: '#FFFFFF',
  sky: '#5BBDE6',
  yellow: '#F2C94C',
  green: '#3FAE7E'
} as const

const DISPLAY_STACK =
  '"A26 Display", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'

const NUMBER_STACK =
  '"A26 Inter", "Inter", "A26 Display", "Noto Sans SC", sans-serif'

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const

export function drawAnnual2026Card(
  ctx: CanvasRenderingContext2D,
  d: A26CardData
): void {
  ctx.save()

  try {
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.shadowColor = COLORS.ink
    ctx.shadowBlur = 0
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0
    ctx.filter = 'none'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.direction = 'ltr'
    ctx.setLineDash([])

    // Clear inherited tracking where the browser exposes these properties.
    const spacingContext = ctx as CanvasRenderingContext2D & {
      letterSpacing?: string
      wordSpacing?: string
    }

    if ('letterSpacing' in ctx) spacingContext.letterSpacing = '0px'
    if ('wordSpacing' in ctx) spacingContext.wordSpacing = '0px'

    ctx.fillStyle = COLORS.navy
    ctx.fillRect(0, 0, A26_CARD_W, A26_CARD_H)

    const margin = 72
    const width = A26_CARD_W - margin * 2
    const gap = 26

    function setFont(size: number, kind: TextKind): void {
      const weight = kind === 'small' ? 700 : 900
      const stack = kind === 'number' ? NUMBER_STACK : DISPLAY_STACK
      ctx.font = `${weight} ${size}px ${stack}`
    }

    function measure(text: string, size: number, kind: TextKind): TextBounds {
      setFont(size, kind)
      const metrics = ctx.measureText(text)
      const left = Number.isFinite(metrics.actualBoundingBoxLeft)
        ? Math.max(0, metrics.actualBoundingBoxLeft)
        : 0
      const right = Number.isFinite(metrics.actualBoundingBoxRight)
        ? Math.max(metrics.width, metrics.actualBoundingBoxRight)
        : metrics.width
      const ascent = Number.isFinite(metrics.actualBoundingBoxAscent)
        ? Math.max(0, metrics.actualBoundingBoxAscent)
        : size * 0.85
      const descent = Number.isFinite(metrics.actualBoundingBoxDescent)
        ? Math.max(0, metrics.actualBoundingBoxDescent)
        : size * 0.2

      return {
        left,
        ascent,
        width: left + right,
        height: ascent + descent
      }
    }

    function fit(
      text: string,
      boxWidth: number,
      boxHeight: number,
      maximum: number,
      floor: number,
      kind: TextKind
    ): FittedText {
      const fits = (bounds: TextBounds): boolean =>
        bounds.width <= boxWidth && bounds.height <= boxHeight

      let size = maximum
      let bounds = measure(text, size, kind)

      if (fits(bounds)) return { text, size, bounds }

      const minimumBounds = measure(text, floor, kind)

      if (fits(minimumBounds)) {
        let low = floor
        let high = maximum

        for (let i = 0; i < 18; i += 1) {
          const middle = (low + high) / 2
          if (fits(measure(text, middle, kind))) low = middle
          else high = middle
        }

        size = low
        bounds = measure(text, size, kind)
        return { text, size, bounds }
      }

      size = floor
      const points = Array.from(text)
      let low = 0
      let high = points.length

      while (low < high) {
        const middle = Math.ceil((low + high) / 2)
        const candidate = `${points.slice(0, middle).join('')}…`

        if (fits(measure(candidate, size, kind))) low = middle
        else high = middle - 1
      }

      let shortened = `${points.slice(0, low).join('')}…`
      bounds = measure(shortened, size, kind)

      // Also handles fonts whose ellipsis alone exceeds the supplied box.
      if (!fits(bounds)) {
        shortened = ''
        bounds = measure('', size, kind)
      }

      return { text: shortened, size, bounds }
    }

    function textBox(
      text: string,
      x: number,
      y: number,
      boxWidth: number,
      boxHeight: number,
      maximum: number,
      floor: number,
      kind: TextKind,
      color: string = COLORS.white
    ): void {
      if (!text || boxWidth <= 0 || boxHeight <= 0) return

      const fitted = fit(text, boxWidth, boxHeight, maximum, floor, kind)
      setFont(fitted.size, kind)
      ctx.fillStyle = color
      ctx.fillText(
        fitted.text,
        x + fitted.bounds.left,
        y + (boxHeight - fitted.bounds.height) / 2 + fitted.bounds.ascent
      )
    }

    function roundedTile(
      x: number,
      y: number,
      tileWidth: number,
      tileHeight: number,
      color: string
    ): void {
      const radius = Math.min(18, tileWidth / 2, tileHeight / 2)

      ctx.beginPath()
      ctx.moveTo(x + radius, y)
      ctx.arcTo(x + tileWidth, y, x + tileWidth, y + tileHeight, radius)
      ctx.arcTo(x + tileWidth, y + tileHeight, x, y + tileHeight, radius)
      ctx.arcTo(x, y + tileHeight, x, y, radius)
      ctx.arcTo(x, y, x + tileWidth, y, radius)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
    }

    function drawYear(x: number, y: number, boxWidth: number, boxHeight: number): number {
      const digits = Array.from('2026')

      function layout(size: number): {
        positions: number[]
        left: number
        ascent: number
        width: number
        height: number
      } {
        setFont(size, 'number')
        const positions: number[] = []
        let advance = 0
        let left = 0
        let right = 0
        let ascent = 0
        let descent = 0

        for (const digit of digits) {
          const metrics = ctx.measureText(digit)
          const bounds = measure(digit, size, 'number')
          positions.push(advance)
          left = Math.min(left, advance - bounds.left)
          right = Math.max(right, advance + bounds.width - bounds.left)
          ascent = Math.max(ascent, bounds.ascent)
          descent = Math.max(descent, bounds.height - bounds.ascent)
          advance += metrics.width - size * 0.06
        }

        return {
          positions,
          left,
          ascent,
          width: right - left,
          height: ascent + descent
        }
      }

      let size = 148
      let result = layout(size)

      for (let i = 0; i < 8; i += 1) {
        if (result.width <= boxWidth && result.height <= boxHeight) break
        size *= Math.min(
          boxWidth / Math.max(1, result.width),
          boxHeight / Math.max(1, result.height)
        ) * 0.999
        result = layout(size)
      }

      setFont(size, 'number')
      ctx.fillStyle = COLORS.white
      const baseline = y + (boxHeight - result.height) / 2 + result.ascent

      for (const [index, digit] of digits.entries()) {
        const position = result.positions[index]
        if (position === undefined) continue
        ctx.fillText(digit, x - result.left + position, baseline)
      }

      return result.width
    }

    let y = margin
    const headerHeight = 112

    const titleX = drawYear(margin, y, 550, headerHeight) + 28
    textBox('SCP 中文站', margin + titleX, y + 12, width - titleX, 34, 30, 22, 'heading')
    textBox('年度关键词', margin + titleX, y + 58, width - titleX, 44, 40, 26, 'heading')

    y += headerHeight + 40

    // 头像在左，名字和加入年份在右，两边竖直居中
    const avatarSize = d.avatar ? 128 : 0
    const nameX = margin + (avatarSize ? avatarSize + 30 : 0)
    const nameWidth = width - (nameX - margin)
    const name = fit(d.name, nameWidth, 104, 92, 42, 'heading')
    const nameHeight = Math.max(42, name.bounds.height)
    const nameTop = y
    const nameBlock = nameHeight + (d.since ? 50 : 0)
    const nameArea = Math.max(avatarSize, nameBlock)
    y += (nameArea - nameBlock) / 2

    if (d.avatar) {
      const r = avatarSize / 2
      const cy = nameTop + nameArea / 2
      const side = Math.min(d.avatar.naturalWidth, d.avatar.naturalHeight)
      ctx.save()
      ctx.beginPath()
      ctx.arc(margin + r, cy, r, 0, Math.PI * 2)
      ctx.fillStyle = COLORS.white
      ctx.fill()
      ctx.beginPath()
      ctx.arc(margin + r, cy, r - 4, 0, Math.PI * 2)
      ctx.clip()
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(
        d.avatar,
        (d.avatar.naturalWidth - side) / 2,
        (d.avatar.naturalHeight - side) / 2,
        side,
        side,
        margin,
        cy - r,
        avatarSize,
        avatarSize
      )
      ctx.restore()
    }

    textBox(
      name.text,
      nameX,
      y,
      nameWidth,
      nameHeight,
      name.size,
      name.size,
      'heading'
    )
    y += nameHeight

    if (d.since) {
      y += 18
      textBox(d.since, nameX, y, nameWidth, 32, 26, 18, 'small')
    }

    y = nameTop + nameArea + 34

    const stats = d.stats.slice(0, 4)
    const tileHeight = stats.length > 0 ? 132 : 0
    const factHeight = d.line ? 90 : 0
    const words = d.words.join('  ')
    const wordsHeight = words ? 98 : 0
    const footerHeight = 28
    const footerY = A26_CARD_H - margin - footerHeight

    // Every optional section includes its preceding gap.
    const lowerHeight =
      gap +
      (tileHeight > 0 ? tileHeight + gap : 0) +
      (factHeight > 0 ? factHeight + gap : 0) +
      (wordsHeight > 0 ? wordsHeight + gap : 0)
    const flexibleHeight = footerY - y - lowerHeight
    const heroHeight = flexibleHeight * 0.25
    const calendarHeight = flexibleHeight - heroHeight

    const rowHeight = calendarHeight / 12
    const firstDotX = margin + 100
    const lastDotX = A26_CARD_W - margin - 9
    const columnStep = (lastDotX - firstDotX) / 30
    const radius = Math.min(9.5, columnStep * 0.36, rowHeight * 0.3)
    const recordedDays = Math.min(365, d.days.length)
    let dayIndex = 0

    for (const [monthIndex, monthLength] of MONTH_LENGTHS.entries()) {
      const rowY = y + monthIndex * rowHeight
      const centerY = rowY + rowHeight / 2

      textBox(
        `${monthIndex + 1}月`,
        margin,
        rowY,
        72,
        rowHeight,
        24,
        16,
        'small'
      )

      for (let day = 0; day < monthLength; day += 1) {
        const centerX = firstDotX + day * columnStep
        const future = dayIndex >= recordedDays

        ctx.beginPath()
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2)

        if (future) {
          ctx.globalAlpha = 0.2
          ctx.strokeStyle = COLORS.white
          ctx.lineWidth = 1.5
          ctx.stroke()
        } else {
          const active = (d.days[dayIndex] ?? 0) > 0
          const peak = dayIndex === d.peak
          ctx.globalAlpha = peak || active ? 1 : 0.14
          ctx.fillStyle = peak ? COLORS.orange : COLORS.white
          ctx.fill()
        }

        ctx.globalAlpha = 1
        dayIndex += 1
      }
    }

    y += calendarHeight + gap

    const heroValue = String(d.activeDays)
    const heroValueWidth = width - 218
    const hero = fit(
      heroValue,
      heroValueWidth,
      heroHeight,
      172,
      44,
      'number'
    )
    const heroTop = y + (heroHeight - hero.bounds.height) / 2

    textBox(
      hero.text,
      margin,
      heroTop,
      heroValueWidth,
      hero.bounds.height,
      hero.size,
      hero.size,
      'number'
    )
    textBox(
      '天有活动',
      margin + Math.min(heroValueWidth, hero.bounds.width) + 22,
      y,
      196,
      heroHeight,
      48,
      30,
      'heading'
    )

    y += heroHeight

    if (stats.length > 0) {
      y += gap
      const tileGap = 14
      const tileWidth = (width - tileGap * (stats.length - 1)) / stats.length
      const tileColors = [COLORS.green, COLORS.sky, COLORS.yellow, COLORS.orange]

      for (const [index, stat] of stats.entries()) {
        const x = margin + index * (tileWidth + tileGap)
        const color = tileColors[index] ?? COLORS.green
        const innerWidth = tileWidth - 36

        roundedTile(x, y, tileWidth, tileHeight, color)
        textBox(
          stat.k,
          x + 18,
          y + 15,
          innerWidth,
          29,
          24,
          14,
          'small',
          COLORS.ink
        )
        textBox(
          `${stat.v}${stat.u ?? ''}`,
          x + 18,
          y + 54,
          innerWidth,
          60,
          58,
          18,
          'number',
          COLORS.ink
        )
      }

      y += tileHeight
    }

    if (words) {
      y += gap
      textBox('关键词', margin, y, width, 27, 24, 16, 'small')
      textBox(words, margin, y + 37, width, 61, 54, 26, 'heading', COLORS.yellow)
      y += wordsHeight
    }

    if (d.line) {
      y += gap
      textBox(d.line.k, margin, y, width, 27, 24, 16, 'small')
      textBox(d.line.v, margin, y + 37, width, 53, 46, 24, 'heading')
      y += factHeight
    }

    y += gap
    textBox(d.url, margin, y, width, footerHeight, 24, 16, 'small')
  } finally {
    ctx.restore()
  }
}

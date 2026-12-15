<template>
  <div ref="wrap" class="a26-mosaic">
    <canvas ref="cv" :aria-label="label" role="img" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

// codes：12 段以 '|' 分隔，每段是一个月的作品；每个字符一篇，'0'-'5' 为原创（类别序号），'a'-'f' 为翻译。
// 画成上下对称的"方块柱状图"：每月一根柱子，轴线以上是原创、以下是翻译，每格一篇，按类别分层。
// bare：只当画面使用，不画月份与"原创/翻译"标注
const props = withDefaults(defineProps<{ codes: string; colors: string[]; label?: string; labelColor?: string; textColor?: string; bare?: boolean }>(), { label: '', labelColor: '#7f8590', textColor: '#d9dbe0', bare: false })

const wrap = ref<HTMLDivElement | null>(null)
const cv = ref<HTMLCanvasElement | null>(null)
let ro: ResizeObserver | null = null
let raf = 0
let finished = false

function cellOf(ch: string) {
  const c = ch.charCodeAt(0)
  if (c >= 48 && c <= 53) return { cat: c - 48, orig: true }
  return { cat: c - 97, orig: false }
}

function layout(w: number, h: number, months: { o: string; t: string }[]) {
  const gutter = props.bare ? 0 : 30
  const n = months.length || 1
  const gGap = Math.max(5, (w - gutter) * 0.012)
  const gW = (w - gutter - gGap * (n - 1)) / n
  const axisH = props.bare ? 8 : 22
  const maxO = Math.max(1, ...months.map(m => m.o.length))
  const maxT = Math.max(1, ...months.map(m => m.t.length))
  let s = Math.min(gW, h)
  for (; s > 1.5; s -= 0.25) {
    const k = Math.floor(gW / s)
    if (k < 1) continue
    if ((Math.ceil(maxO / k) + Math.ceil(maxT / k)) * s + axisH <= h) break
  }
  const k = Math.max(1, Math.floor(gW / s))
  const topH = Math.ceil(maxO / k) * s
  const used = (Math.ceil(maxO / k) + Math.ceil(maxT / k)) * s + axisH
  const y0 = Math.max(0, (h - used) / 2) // 在画布里垂直居中
  return { gutter, gGap, gW, s, k, axisTop: y0 + topH, axisH }
}

function draw(progress: number) {
  const canvas = cv.value
  const box = wrap.value
  if (!canvas || !box) return
  const w = box.clientWidth
  const h = box.clientHeight
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  // 每月拆成原创（数字）与翻译（字母）两组，各自已按类别排序
  const months = props.codes.split('|').map(m => ({ o: m.replace(/[a-f]/g, ''), t: m.replace(/[0-5]/g, '') }))
  const { gutter, gGap, gW, s, k, axisTop, axisH } = layout(w, h, months)
  const gap = Math.min(1.5, s * 0.16)
  const tile = (ch: string, x: number, y: number) => {
    const { cat, orig } = cellOf(ch)
    ctx.globalAlpha = orig ? 1 : 0.5
    ctx.fillStyle = props.colors[cat] || '#888'
    ctx.fillRect(x + gap / 2, y + gap / 2, s - gap, s - gap)
  }
  months.forEach((m, gi) => {
    const gx = gutter + gi * (gW + gGap) + (gW - k * s) / 2
    const so = Math.floor(m.o.length * progress)
    for (let j = 0; j < so; j++) tile(m.o[j], gx + (j % k) * s, axisTop - (Math.floor(j / k) + 1) * s)
    const st = Math.floor(m.t.length * progress)
    for (let j = 0; j < st; j++) tile(m.t[j], gx + (j % k) * s, axisTop + axisH + Math.floor(j / k) * s)
    if (props.bare) return
    ctx.globalAlpha = 1
    ctx.fillStyle = props.labelColor
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${gi + 1}月`, gutter + gi * (gW + gGap) + gW / 2, axisTop + axisH / 2)
  })
  // 轴线两侧的"原创 / 翻译"标签
  ctx.globalAlpha = 1
  if (props.bare) return
  ctx.font = '600 12px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = props.textColor
  ctx.fillText('原创', 0, axisTop - 4)
  ctx.fillStyle = props.labelColor
  ctx.textBaseline = 'top'
  ctx.fillText('翻译', 0, axisTop + axisH + 4)
}

function animate() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  cancelAnimationFrame(raf)
  finished = false
  if (reduce) { finished = true; draw(1); return }
  const t0 = performance.now()
  const dur = 1800
  const step = (t: number) => {
    const k = Math.min(1, (t - t0 - 250) / dur)
    draw(Math.max(0, 1 - Math.pow(1 - k, 3)))
    if (k < 1) raf = requestAnimationFrame(step)
    else finished = true
  }
  raf = requestAnimationFrame(step)
}

onMounted(() => {
  animate()
  ro = new ResizeObserver(() => { if (finished) draw(1) })
  if (wrap.value) ro.observe(wrap.value)
})
watch(() => props.codes, () => animate())
onBeforeUnmount(() => { cancelAnimationFrame(raf); ro?.disconnect() })
</script>

<style scoped>
.a26-mosaic { width: 100%; height: 100%; min-height: 160px; }
canvas { display: block; }
</style>

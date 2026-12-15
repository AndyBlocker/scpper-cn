<template>
  <div ref="wrap" class="a26-mosaic">
    <canvas ref="cv" :aria-label="label" role="img" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

// codes：12 段以 '|' 分隔，每段是一个月的作品；每个字符一篇，'0'-'5' 为原创（类别序号），'a'-'f' 为翻译。
// 画成"方块柱状图"：每月一根柱子，柱内每格一篇作品，自下而上按类别分层。
const props = withDefaults(defineProps<{ codes: string; colors: string[]; label?: string; labelColor?: string }>(), { label: '', labelColor: '#7f8590' })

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

function layout(w: number, h: number, months: string[]) {
  const n = months.length || 1
  const gGap = Math.max(6, w * 0.014)
  const gW = (w - gGap * (n - 1)) / n
  const usableH = h - 22
  const maxCount = Math.max(1, ...months.map(m => m.length))
  let s = Math.min(gW, usableH)
  for (; s > 1.5; s -= 0.25) {
    const k = Math.floor(gW / s)
    if (k < 1) continue
    if (Math.ceil(maxCount / k) * s <= usableH) break
  }
  const k = Math.max(1, Math.floor(gW / s))
  return { gGap, gW, s, k, baseY: usableH }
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
  const months = props.codes.split('|')
  const { gGap, gW, s, k, baseY } = layout(w, h, months)
  const gap = Math.min(1.5, s * 0.16)
  months.forEach((m, gi) => {
    const gx = gi * (gW + gGap) + (gW - k * s) / 2
    const shown = Math.floor(m.length * progress)
    for (let j = 0; j < shown; j++) {
      const { cat, orig } = cellOf(m[j])
      const x = gx + (j % k) * s
      const y = baseY - (Math.floor(j / k) + 1) * s
      ctx.globalAlpha = orig ? 1 : 0.42
      ctx.fillStyle = props.colors[cat] || '#888'
      ctx.fillRect(x + gap / 2, y + gap / 2, s - gap, s - gap)
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = props.labelColor
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(String(gi + 1), gi * (gW + gGap) + gW / 2, h - 5)
  })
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

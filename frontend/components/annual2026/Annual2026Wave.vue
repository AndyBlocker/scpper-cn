<template>
  <!-- 声波：一根竖条是一篇作品，按发布时间从左到右排，越高这个词出现得越多 -->
  <div class="wv">
    <div class="wv-h">
      <button type="button" class="wv-b" :aria-label="playing ? '停止' : '播放'" @click="toggle">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3l15 9-15 9z'" /></svg>
      </button>
      <ul class="wv-lg"><li v-for="c in legend" :key="c.k"><i :style="{ background: c.c }" />{{ c.k }}</li></ul>
      <p>一根竖条是一篇作品，越高“{{ sound.word }}”越多</p>
    </div>
    <div v-for="(t, i) in tracks" :key="i" class="wv-t" data-tip>
      <span class="wv-m num">{{ i * 3 + 1 }}–{{ i * 3 + 3 }}<small>月</small></span>
      <div class="wv-p" @pointermove="hover($event, i)" @pointerleave="leave" @click="onClick($event, e => pick(e, i))">
        <svg :viewBox="`0 0 ${t.works.length} 100`" preserveAspectRatio="none" aria-hidden="true" :class="{ dim: playing }">
          <path v-for="p in t.paths" :key="p.c" :d="p.d" :stroke="p.c" />
        </svg>
        <svg v-if="playing" :viewBox="`0 0 ${t.works.length} 100`" preserveAspectRatio="none" aria-hidden="true" class="on" :style="{ clipPath: `inset(0 ${100 - 100 * Math.max(0, Math.min(1, (at - t.from) / t.works.length))}% 0 0)` }">
          <path v-for="p in t.paths" :key="p.c" :d="p.d" :stroke="p.c" />
        </svg>
        <span class="wv-x" :class="t.top.at > .6 ? 'r' : ''" :style="t.top.at > .6 ? { right: `${100 - t.top.at * 100}%` } : { left: `${t.top.at * 100}%` }">{{ t.top.t }}<b class="num">{{ t.top.n }}</b></span>
      </div>
      <Annual2026Tip :tip="now === i ? tip : null" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { A26Site } from '~/composables/useAnnual2026'
import { CAT_COLORS, CAT_ORDER, PAL } from '~/composables/useAnnual2026'
import { useAnnual2026Tip } from '~/composables/useAnnual2026Tip'

const props = defineProps<{ sound: NonNullable<A26Site['sound']> }>()
const { tip, onMove, onLeave, onClick } = useAnnual2026Tip()
const now = ref(-1)
const COLORS = CAT_ORDER.map(c => CAT_COLORS[c] || PAL.gray)
const SHORT = ['SCP', '故事', 'GoI', '图书馆', '艺术', '文章']
const max = computed(() => Math.max(1, ...props.sound.works.map(w => w[1])))
const legend = computed(() => COLORS.map((c, i) => ({ c, k: SHORT[i]!, n: props.sound.works.filter(w => w[3] === i).length })).filter(x => x.n))
const tracks = computed(() => {
  let from = 0
  return [0, 1, 2, 3].map((q) => {
    const works = props.sound.works.filter(w => Math.floor((w[0] - 1) / 3) === q)
    const d = COLORS.map(() => [] as string[])
    let k = 0
    works.forEach((w, i) => {
      const h = 2 + 44 * (w[1] / max.value) ** 0.6
      d[w[3]]!.push(`M${i + 0.5} ${(52 - h).toFixed(1)}V${(52 + h).toFixed(1)}`)
      if (w[1] > works[k]![1]) k = i
    })
    const out = { works, from, paths: d.map((x, i) => ({ c: COLORS[i]!, d: x.join('') })).filter(x => x.d), top: { at: (k + 0.5) / (works.length || 1), t: works[k]?.[4] || '', n: works[k]?.[1] || 0 } }
    from += works.length
    return out
  }).filter(t => t.works.length)
})

function pick(ev: MouseEvent, i: number) {
  const t = tracks.value[i]!
  now.value = i
  const b = (ev.currentTarget as HTMLElement).getBoundingClientRect()
  const w = t.works[Math.floor(((ev.clientX - b.left) / b.width) * t.works.length)]
  return w ? { t: w[4], s: w[5], v: String(w[1]), to: `/page/${w[2]}` } : null
}
const hover = (ev: PointerEvent, i: number) => onMove(ev, e => pick(e, i))
const leave = () => onLeave()

// ---------- 播放：每篇作品一声，次数越多音越高越响，26 秒走完一年 ----------
const SECONDS = 26
const playing = ref(false)
const at = ref(0)
let ctx: AudioContext | null = null
let raf = 0
function stop() {
  playing.value = false
  cancelAnimationFrame(raf)
  ctx?.close().catch(() => {})
  ctx = null
}
function toggle() {
  if (playing.value) { stop(); return }
  const works = props.sound.works
  const ac = new AudioContext()
  ctx = ac
  const out = ac.createDynamicsCompressor()
  out.connect(ac.destination)
  const t0 = ac.currentTime + 0.15
  const step = SECONDS / works.length
  let next = 0
  playing.value = true
  at.value = 0
  // 只提前排半秒的音，停止时不会留下一长串
  const tick = () => {
    if (ctx !== ac) return
    const el = ac.currentTime - t0
    at.value = Math.max(0, el / step)
    for (; next < works.length && next * step < el + 0.5; next++) {
      const v = Math.sqrt(works[next]![1] / max.value)
      const o = ac.createOscillator()
      const g = ac.createGain()
      const t = t0 + next * step
      o.type = 'triangle'
      o.frequency.value = 170 * 2 ** (v * 3.2)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.03 + 0.3 * v, t + 0.006)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09 + 0.3 * v)
      o.connect(g).connect(out)
      o.start(t)
      o.stop(t + 0.42)
    }
    if (el > SECONDS + 0.5) { stop(); return }
    raf = requestAnimationFrame(tick)
  }
  tick()
}
onBeforeUnmount(stop)
</script>

<style scoped>
.wv { flex: 1; display: flex; flex-direction: column; padding: 16px var(--mx) 56px; }
.wv-h { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
.wv-h p { flex-basis: 100%; margin: 0; font-size: 13px; font-weight: 700; opacity: .8; }
.wv-b { width: 52px; height: 52px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 50%; background: #fff; color: #0e0e0e; cursor: pointer; }
.wv-b svg { width: 24px; height: 24px; fill: currentColor; }
.wv-lg { flex: 1; list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; font-weight: 700; }
.wv-lg li { display: flex; align-items: center; gap: 6px; }
.wv-lg i { width: 12px; height: 12px; border-radius: 3px; }
.wv-t { position: relative; flex: 1; min-height: 116px; display: flex; flex-direction: column; margin-top: 14px; }
.wv-m { white-space: nowrap; font-size: 15px; font-weight: 900; }
.wv-m small { margin-left: 3px; font-family: var(--a26-disp); font-size: .8em; }
.wv-p { position: relative; flex: 1; cursor: pointer; background: linear-gradient(rgba(255, 255, 255, .22), rgba(255, 255, 255, .22)) 0 52% / 100% 1px no-repeat; }
.wv-p svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.wv-p svg.dim { opacity: .32; }
.wv-p path { fill: none; stroke-width: .7; }
.wv-x { position: absolute; top: -6px; max-width: 60%; display: flex; gap: 7px; align-items: baseline; font-family: var(--a26-disp); font-size: 12px; font-weight: 900; white-space: nowrap; pointer-events: none; }
.wv-x b { font-size: 15px; }
@media (min-width: 960px) {
  .wv { padding: 0 var(--mx) 40px; }
  /* 播放键和图例放到大字右边，把高度留给声波 */
  .wv-h { position: absolute; right: var(--mx); top: 96px; justify-content: flex-end; }
  .wv-h p { font-size: 15px; text-align: right; }
  .wv-b { width: 64px; height: 64px; }
  .wv-lg { flex: none; font-size: 15px; gap: 4px 20px; }
  .wv-t { flex-direction: row; gap: 24px; margin-top: 12px; min-height: 108px; }
  .wv-m { flex: 0 0 104px; align-self: center; font-size: 25px; }
  .wv-x { font-size: 15px; }
  .wv-x b { font-size: 20px; }
}
</style>

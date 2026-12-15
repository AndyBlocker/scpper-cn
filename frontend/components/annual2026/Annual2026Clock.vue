<template>
  <figure class="a26-clock" :class="{ on: active }">
    <svg viewBox="-16 -16 352 352" role="img" :aria-label="ariaLabel">
      <circle cx="160" cy="160" :r="R0 - 6" class="face" />
      <g v-for="(b, h) in bars" :key="h" :style="{ '--h': h }">
        <path :d="b.d" :class="['bar', { peak: h === peakHour }]" />
        <title>{{ h }} 点：{{ fmtInt(hours[h]) }} 条</title>
      </g>
      <g v-for="t in ticks" :key="t.h">
        <text :x="t.x" :y="t.y" class="tick" text-anchor="middle" dominant-baseline="middle">{{ t.h }}</text>
      </g>
      <text x="160" y="150" class="center-big" text-anchor="middle">{{ peakHour }}:00</text>
      <text x="160" y="178" class="center-small" text-anchor="middle">{{ centerLabel }}</text>
    </svg>
  </figure>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { fmtInt } from '~/composables/useAnnual2026'

const props = withDefaults(defineProps<{ hours: number[]; active?: boolean; centerLabel?: string }>(), { active: true, centerLabel: '发帖最多的时刻' })

const R0 = 74
const R1 = 150
const max = computed(() => Math.max(1, ...props.hours))
const peakHour = computed(() => props.hours.indexOf(max.value))

function arc(h: number, len: number) {
  const a0 = ((h - 0.38) / 24) * Math.PI * 2 - Math.PI / 2
  const a1 = ((h + 0.38) / 24) * Math.PI * 2 - Math.PI / 2
  const r1 = R0 + len
  const p = (r: number, a: number) => `${(160 + r * Math.cos(a)).toFixed(2)},${(160 + r * Math.sin(a)).toFixed(2)}`
  return `M${p(R0, a0)} L${p(r1, a0)} A${r1},${r1} 0 0 1 ${p(r1, a1)} L${p(R0, a1)} A${R0},${R0} 0 0 0 ${p(R0, a0)} Z`
}
const bars = computed(() => props.hours.map((v, h) => ({ d: arc(h, Math.max(2, (v / max.value) * (R1 - R0))) })))
const ticks = computed(() => [0, 6, 12, 18].map((h) => {
  const a = (h / 24) * Math.PI * 2 - Math.PI / 2
  return { h, x: 160 + (R1 + 13) * Math.cos(a), y: 160 + (R1 + 13) * Math.sin(a) }
}))
const ariaLabel = computed(() => `24 小时分布，${peakHour.value} 点最多，共 ${fmtInt(props.hours.reduce((a, b) => a + b, 0))} 条`)
</script>

<style scoped>
.a26-clock { margin: 0; width: 100%; max-width: 340px; }
svg { display: block; width: 100%; height: auto; }
.face { fill: none; stroke: var(--a26-rule); stroke-width: 1; }
.bar { fill: var(--a26-h2); transform-origin: 160px 160px; transition: transform .55s cubic-bezier(.2, .8, .2, 1), opacity .4s ease; transition-delay: calc(var(--h, 0) * 18ms); }
.bar.peak { fill: var(--a26-accent); }
.face { fill: none; }
.tick { font-family: var(--a26-mono); font-size: 11px; fill: var(--a26-mute); }
.center-big { font-family: var(--a26-sans); font-weight: 800; font-size: 34px; fill: var(--a26-ink); }
.center-small { font-size: 12px; fill: var(--a26-mute); }
@media (prefers-reduced-motion: reduce) { .bar { transition: none; } }
</style>

<template>
  <div class="a26-bf" :class="{ compact, on: active }" role="img" :aria-label="aria">
    <div class="side" aria-hidden="true">
      <span class="up">{{ upLabel }}</span>
      <span class="down">{{ downLabel }}</span>
    </div>
    <div class="cols">
      <div v-for="(it, i) in items" :key="it.label" class="col" :style="{ '--c': it.color || 'var(--hue)', '--i': i }" :title="`${it.label}：${upLabel} ${it.up}，${downLabel} ${it.down}`">
        <div class="half up">
          <span v-if="showNumbers" class="num">{{ fmtInt(it.up) }}</span>
          <i :style="{ height: `${(it.up / max) * 100}%` }" />
        </div>
        <div class="axis">
          <b>{{ it.label }}</b>
          <em v-if="it.sub">{{ it.sub }}</em>
        </div>
        <div class="half down">
          <i :style="{ height: `${(it.down / max) * 100}%` }" />
          <span v-if="showNumbers" class="num">{{ fmtInt(it.down) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { fmtInt } from '~/composables/useAnnual2026'

// 上下对称柱状图：一条横轴，上方原创、下方翻译，两侧用同一比例尺。
const props = withDefaults(defineProps<{
  items: { label: string; sub?: string; up: number; down: number; color?: string }[]
  upLabel?: string
  downLabel?: string
  showNumbers?: boolean
  compact?: boolean
  active?: boolean
}>(), { upLabel: '原创', downLabel: '翻译', showNumbers: true, compact: false, active: true })

const max = computed(() => Math.max(1, ...props.items.map(i => Math.max(i.up, i.down))))
const aria = computed(() => props.items.map(i => `${i.label} ${props.upLabel} ${i.up} ${props.downLabel} ${i.down}`).join('，'))
</script>

<style scoped>
.a26-bf { --half: min(26vh, 240px); --axis: 52px; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; }
.a26-bf.compact { --half: 62px; --axis: 22px; gap: 8px; }
.side { display: grid; grid-template-rows: var(--half) var(--axis) var(--half); font-size: 12.5px; font-weight: 700; letter-spacing: .04em; color: var(--a26-ink2); }
.side .up { grid-row: 1; align-self: end; padding-bottom: 6px; }
.side .down { grid-row: 3; align-self: start; padding-top: 6px; color: var(--a26-mute); }
.side span { writing-mode: vertical-rl; }
.compact .side { font-size: 11px; }
.cols { display: flex; gap: clamp(4px, 1vw, 14px); min-width: 0; }
.compact .cols { gap: 3px; }
.col { flex: 1; min-width: 0; display: grid; grid-template-rows: var(--half) var(--axis) var(--half); }
.half { display: flex; flex-direction: column; align-items: center; min-height: 0; }
.half.up { justify-content: flex-end; }
.half.down { justify-content: flex-start; }
.half i { display: block; width: min(100%, 96px); min-height: 2px; background: var(--c); transition: transform .8s cubic-bezier(.2, .8, .2, 1); transition-delay: calc(var(--i, 0) * 50ms + 120ms); }
.compact .half i { width: min(100%, 16px); }
.half.up i { border-radius: 6px 6px 1px 1px; transform-origin: bottom center; }
.half.down i { border-radius: 1px 1px 6px 6px; transform-origin: top center; background: color-mix(in oklab, var(--c) 42%, var(--bg, #0e0f13)); }
.num { font-size: 13px; font-weight: 750; font-variant-numeric: tabular-nums; color: var(--a26-ink); padding: 4px 0; }
.axis { display: grid; place-items: center; align-content: center; gap: 1px; border-top: 1px solid var(--a26-rule); border-bottom: 1px solid var(--a26-rule); text-align: center; min-width: 0; }
.axis b { font-size: 13px; font-weight: 750; color: var(--c); line-height: 1.15; word-break: keep-all; overflow-wrap: anywhere; max-width: 100%; }
.axis em { font-style: normal; font-size: 11.5px; color: var(--a26-mute); font-variant-numeric: tabular-nums; }
.compact .axis { border: 0; }
.compact .axis b { word-break: normal; font-size: 10.5px; font-weight: 500; color: var(--a26-mute); font-family: var(--a26-mono); }
.a26-bf:not(.on) .half.up i, .a26-bf:not(.on) .half.down i { transform: scaleY(0); }
@media (max-width: 600px) { .a26-bf { --half: 21vh; --axis: 58px; } .axis b { font-size: 11px; } .num { font-size: 11px; } }
@media (prefers-reduced-motion: reduce) { .half i { transition: none; } .a26-bf:not(.on) .half i { transform: none; } }
</style>

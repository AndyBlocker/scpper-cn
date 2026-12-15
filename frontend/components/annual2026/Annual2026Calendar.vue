<template>
  <div class="a26-cal" :class="{ on: active, compact }">
    <div class="a26-cal-months">
      <div v-for="m in months" :key="m.month" class="a26-cal-month" :style="{ '--m': m.month }">
        <div class="a26-cal-mlabel">{{ m.month + 1 }} 月</div>
        <div class="a26-cal-grid">
          <span v-for="b in m.blank" :key="`b${b}`" class="a26-cal-cell blank" aria-hidden="true" />
          <button
            v-for="c in m.cells"
            :key="c.idx"
            type="button"
            class="a26-cal-cell"
            :class="[`l${c.level}`, { note: c.note, future: c.future, sel: c.idx === (selected ?? defaultDay) }]"
            :aria-label="cellLabel(c)"
            @mouseenter="selected = c.idx"
            @focus="selected = c.idx"
            @click="selected = c.idx"
          />
        </div>
      </div>
    </div>
    <div v-if="!compact" class="a26-cal-foot">
      <p class="a26-cal-readout" aria-live="polite">
        <template v-if="sel">
          <b>{{ sel.label }}</b>
          <span v-if="sel.future"> · 尚未到来</span>
          <span v-else> · {{ fmtInt(sel.value) }} {{ unit }}</span>
          <span v-if="sel.note" class="a26-cal-note"> · {{ sel.note }}</span>
        </template>
        <template v-else>{{ hint }}</template>
      </p>
      <div class="a26-cal-legend" aria-hidden="true">
        <span>少</span><i class="l1" /><i class="l2" /><i class="l3" /><i class="l4" /><i class="l5" /><span>多</span>
        <template v-if="hasNotes"><i class="note-key" /><span>有说明的日期</span></template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayLabel, fmtInt, isoDay } from '~/composables/useAnnual2026'

const props = withDefaults(defineProps<{
  start: string
  values: number[]          // index 0 = start；长度即已有数据的天数
  notes?: Record<string, string>
  unit?: string
  active?: boolean
  hint?: string
  totalDays?: number
  compact?: boolean
  defaultDay?: number | null
}>(), { compact: false, defaultDay: null, notes: () => ({}), unit: '票', active: true, hint: '悬停或点击任一日期查看数值', totalDays: 365 })

const selected = ref<number | null>(null)

const thresholds = computed(() => {
  const nz = props.values.filter(v => v > 0).sort((a, b) => a - b)
  if (!nz.length) return [1, 1, 1, 1]
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))]
  return [q(0.2), q(0.4), q(0.6), q(0.8)]
})

function level(v: number) {
  if (!v) return 0
  const t = thresholds.value
  if (v < t[0]) return 1
  if (v < t[1]) return 2
  if (v < t[2]) return 3
  if (v < t[3]) return 4
  return 5
}

interface Cell { idx: number; level: number; value: number; note?: string; future: boolean; label: string }

const months = computed(() => {
  const out: { month: number; blank: number; cells: Cell[] }[] = []
  const base = new Date(`${props.start}T00:00:00Z`)
  for (let idx = 0; idx < props.totalDays; idx++) {
    const d = new Date(base); d.setUTCDate(d.getUTCDate() + idx)
    const m = d.getUTCMonth()
    if (!out[m]) {
      const dow = (d.getUTCDay() + 6) % 7 // 周一为 0
      out[m] = { month: m, blank: dow, cells: [] }
    }
    const future = idx >= props.values.length
    const value = future ? 0 : (props.values[idx] || 0)
    out[m].cells.push({ idx, level: future ? 0 : level(value), value, note: props.notes[isoDay(props.start, idx)], future, label: dayLabel(props.start, idx) })
  }
  return out
})

// 未选中时默认展示 defaultDay（如全年最多的一天），图表自己给出重点
const sel = computed(() => {
  const want = selected.value ?? props.defaultDay
  if (want == null) return null
  for (const m of months.value) for (const c of m.cells) if (c.idx === want) return c
  return null
})
const hasNotes = computed(() => Object.keys(props.notes).length > 0)

function cellLabel(c: Cell) {
  if (c.future) return `${c.label}，尚未到来`
  return `${c.label}，${c.value} ${props.unit}${c.note ? `，${c.note}` : ''}`
}
</script>

<style scoped>
.a26-cal { display: grid; gap: 14px; }
.a26-cal-months { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 18px 16px; }
@media (max-width: 760px) { .a26-cal-months { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px 10px; } }
@media (max-width: 480px) { .a26-cal-months { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.a26-cal.compact .a26-cal-months { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px 10px; }
.a26-cal.compact .a26-cal-cell { pointer-events: none; }
.a26-cal-mlabel { font-family: var(--a26-mono); font-size: 11px; letter-spacing: .06em; color: var(--a26-mute); margin-bottom: 5px; }
.a26-cal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; }
.a26-cal-cell { aspect-ratio: 1; border-radius: 3px; transition: transform .15s ease; border: 0; padding: 0; background: var(--a26-h0); cursor: pointer; min-width: 0; }
.a26-cal-cell.blank { background: transparent; cursor: default; }
.a26-cal-cell.future { background: transparent; box-shadow: inset 0 0 0 1px var(--a26-rule); cursor: default; }
.a26-cal-cell.l1 { background: var(--a26-h1); } .a26-cal-cell.l2 { background: var(--a26-h2); }
.a26-cal-cell.l3 { background: var(--a26-h3); } .a26-cal-cell.l4 { background: var(--a26-h4); }
.a26-cal-cell.l5 { background: var(--a26-h5); }
.a26-cal-cell.note { box-shadow: 0 0 0 1.5px var(--a26-accent); }
.a26-cal-cell:not(.blank):not(.future):hover { transform: scale(1.25); position: relative; z-index: 2; }
.a26-cal-cell.sel, .a26-cal-cell:focus-visible { outline: 2px solid var(--a26-ink); outline-offset: 1px; position: relative; z-index: 1; }
.a26-cal-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 20px; align-items: center; }
.a26-cal-readout { margin: 0; font-size: 14px; color: var(--a26-ink2); min-height: 1.6em; }
.a26-cal-readout b { color: var(--a26-ink); }
.a26-cal-note { color: var(--a26-accent); }
.a26-cal-legend { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--a26-mute); }
.a26-cal-legend i { width: 11px; height: 11px; border-radius: 2px; display: inline-block; }
.a26-cal-legend i.l1 { background: var(--a26-h1); } .a26-cal-legend i.l2 { background: var(--a26-h2); }
.a26-cal-legend i.l3 { background: var(--a26-h3); } .a26-cal-legend i.l4 { background: var(--a26-h4); }
.a26-cal-legend i.l5 { background: var(--a26-h5); }
.a26-cal-legend i.note-key { margin-left: 10px; background: transparent; box-shadow: inset 0 0 0 1.5px var(--a26-accent); }
/* 入场：逐月显影（JS 启用且尚未激活时才隐藏） */
.a26-cal-month { transition: opacity .5s ease, transform .6s cubic-bezier(.2, .8, .2, 1); transition-delay: calc(var(--m, 0) * 35ms); }
@media (prefers-reduced-motion: reduce) { .a26-cal-month { transition: none; } }
</style>

<template>
  <span class="a26-num">{{ text }}</span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fmtInt, fmtPct } from '~/composables/useAnnual2026'

const props = withDefaults(defineProps<{
  value: number
  active?: boolean
  format?: 'int' | 'pct' | 'pct0'
  duration?: number
}>(), { active: true, format: 'int', duration: 1100 })

// SSR 与首帧都输出最终值，水合后再按需从 0 起跳，避免 hydration 不一致。
const shown = ref(props.value)
const played = ref(false)
let raf = 0

const text = computed(() => {
  if (props.format === 'pct') return fmtPct(shown.value, 1)
  if (props.format === 'pct0') return fmtPct(shown.value, 0)
  return fmtInt(shown.value)
})

function reduced() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function play() {
  if (played.value) return
  played.value = true
  if (reduced()) { shown.value = props.value; return }
  const t0 = performance.now()
  const target = props.value
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / props.duration)
    const e = 1 - Math.pow(1 - k, 3)
    shown.value = target * e
    if (k < 1) raf = requestAnimationFrame(step)
    else shown.value = target
  }
  raf = requestAnimationFrame(step)
}

onMounted(() => {
  if (props.active) { played.value = true; return }
  if (!reduced()) shown.value = 0
})

watch(() => props.active, (on) => { if (on) play() })
watch(() => props.value, (v) => { if (played.value) shown.value = v })
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

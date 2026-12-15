<template>
  <div class="a26-tl" :class="{ on: active }">
    <div class="a26-tl-axis" aria-hidden="true">
      <span v-for="m in 12" :key="m" :style="{ left: `${((m - 1) / 12) * 100}%` }">{{ m }}月</span>
    </div>
    <ol class="a26-tl-rows">
      <li v-for="(c, i) in rows" :key="c.tag" :style="{ '--i': i }">
        <span class="a26-tl-bar" :style="{ left: `${c.x0}%`, width: `${Math.max(c.x1 - c.x0, 0.9)}%` }" />
        <span class="a26-tl-label" :class="{ right: c.x0 > 72 }" :style="c.x0 > 72 ? { right: `${100 - c.x1}%` } : { left: `${c.x0}%` }">
          <b>{{ c.name }}</b> {{ c.entries }} 篇 · {{ c.authors }} 位作者
        </span>
      </li>
    </ol>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  items: { tag: string; name?: string; entries: number; authors: number; first: string; last: string }[]
  active?: boolean
}>(), { active: true })

const pos = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  const s = Date.UTC(d.getUTCFullYear(), 0, 1)
  return ((d.getTime() - s) / 86400000 / 365) * 100
}
const rows = computed(() => props.items.map(c => ({
  ...c,
  name: c.name || c.tag.replace(/^_?2026/, ''),
  x0: pos(c.first),
  x1: pos(c.last) + 100 / 365
})))
</script>

<style scoped>
.a26-tl { position: relative; display: grid; gap: 8px; }
.a26-tl-axis { position: relative; height: 18px; border-bottom: 1px solid var(--a26-rule); }
.a26-tl-axis span { position: absolute; top: 0; font-family: var(--a26-mono); font-size: 11px; color: var(--a26-mute); padding-left: 3px; border-left: 1px solid var(--a26-rule); height: 18px; line-height: 16px; }
.a26-tl-rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.a26-tl-rows li { position: relative; height: 34px; }
.a26-tl-bar { position: absolute; bottom: 4px; height: 8px; border-radius: 4px; background: var(--a26-accent); transform-origin: left center; transition: transform .6s cubic-bezier(.2, .8, .2, 1) calc(var(--i, 0) * 45ms); }
.a26-tl-label { position: absolute; top: 0; font-size: 12.5px; color: var(--a26-ink2); white-space: nowrap; line-height: 18px; }
.a26-tl-label b { color: var(--a26-ink); font-weight: 600; }
@media (max-width: 520px) { .a26-tl-label { font-size: 11.5px; } .a26-tl-axis span:nth-child(even) { visibility: hidden; } }
@media (prefers-reduced-motion: reduce) { .a26-tl-bar { transition: none; } }
</style>

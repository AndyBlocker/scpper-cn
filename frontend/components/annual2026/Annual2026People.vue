<template>
  <!-- 名字就在旁边，头像对读屏软件隐藏。只用 span / img：署名常在 <p> 里，不能放 div -->
  <span v-if="people.length" class="pp" :style="{ '--px': `${size}px` }" aria-hidden="true">
    <template v-for="p in people" :key="p.wid ?? p.name">
      <img v-if="p.wid && !bad.has(p.wid)" :src="`/api/avatar/${p.wid}`" :width="size" :height="size" alt="" loading="lazy" decoding="async" draggable="false" @error="bad.add(p.wid)">
      <span v-else class="pp-0">{{ Array.from(p.name)[0] }}</span>
    </template>
  </span>
</template>

<script setup lang="ts">
import type { A26Person } from '~/composables/useAnnual2026'

withDefaults(defineProps<{ people: A26Person[]; size?: number }>(), { size: 20 })
const bad = reactive(new Set<number>())
</script>

<style scoped>
.pp { display: inline-flex; flex: none; vertical-align: middle; }
.pp > * { width: var(--px); height: var(--px); box-sizing: border-box; border-radius: 50%; border: max(1.5px, calc(var(--px) * .035)) solid currentColor; background: #fff; object-fit: cover; }
.pp > * + * { margin-left: calc(var(--px) * -.28); }
.pp-0 { display: grid; place-items: center; font-size: calc(var(--px) * .5); font-weight: 900; line-height: 1; color: #0e0e0e; }
</style>

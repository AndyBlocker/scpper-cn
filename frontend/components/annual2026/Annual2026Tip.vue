<template>
  <component :is="tip.to ? NuxtLink : 'div'" v-if="tip" :to="tip.to" :target="tip.to ? '_blank' : undefined" class="tip" :class="{ below: tip.below }" :style="{ '--x': `${tip.x}px`, '--y': `${tip.y}px` }">
    <b>{{ tip.t }}</b><span v-if="tip.s">{{ tip.s }}</span><strong v-if="tip.v" class="num">{{ tip.v }}</strong>
  </component>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import type { A26TipData } from '~/composables/useAnnual2026Tip'

defineProps<{ tip: (A26TipData & { x: number; y: number; below: boolean }) | null }>()
</script>

<style scoped>
/* 用 clamp 把提示框留在图里：左右各 124px 是它的一半宽 */
.tip { position: absolute; z-index: 5; left: clamp(124px, var(--x), 100% - 124px); top: var(--y); width: 232px; box-sizing: border-box; padding: 10px 14px; border-radius: 10px; background: #fff; color: #0e0e0e; box-shadow: 0 0 0 2px #0e0e0e; text-decoration: none; transform: translate(-50%, calc(-100% - 16px)); display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1px 10px; font-size: 12px; line-height: 1.4; }
.tip.below { transform: translate(-50%, 22px); }
.tip b { font-size: 14px; font-weight: 700; overflow-wrap: anywhere; }
.tip span { grid-column: 1; font-weight: 700; color: #555; overflow-wrap: anywhere; }
.tip strong { grid-column: 2; grid-row: 1 / span 2; align-self: center; font-size: 19px; font-weight: 900; }
@media (hover: hover) { .tip { pointer-events: none; } }
</style>

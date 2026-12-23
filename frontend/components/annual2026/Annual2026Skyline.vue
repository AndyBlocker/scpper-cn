<template>
  <!-- 天际线：一栋楼是一个钟点，一扇亮着的窗是一篇写到这个时间的作品 -->
  <div class="sy" data-tip>
    <ol>
      <li v-for="(h, i) in hours" :key="i" :class="{ top: i === top }">
        <b v-if="i === top" class="num">{{ h.length }}</b>
        <div class="sy-b">
          <i v-for="(w, j) in h" :key="j" @pointermove="onMove($event, () => card(w))" @pointerleave="onLeave" @click="onClick($event, () => card(w))" />
        </div>
        <span class="num">{{ i }}</span>
      </li>
    </ol>
    <Annual2026Tip :tip="tip" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { A26InWorks } from '~/composables/useAnnual2026'
import { useAnnual2026Tip } from '~/composables/useAnnual2026Tip'

const props = defineProps<{ hours: A26InWorks['clock'] }>()
const { tip, onMove, onLeave, onClick } = useAnnual2026Tip()
const top = computed(() => props.hours.reduce((a, h, i, all) => (h.length > all[a]!.length ? i : a), 0))
const card = (w: [number, string, string, string]) => ({ t: w[1], s: `${w[3]} · ${w[2]}`, to: `/page/${w[0]}` })
</script>

<style scoped>
.sy { position: relative; flex: 1; display: flex; align-items: flex-end; padding: 40px 8px 0; }
.sy ol { list-style: none; width: 100%; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(24, minmax(0, 1fr)); align-items: end; }
.sy li { display: flex; flex-direction: column; align-items: stretch; text-align: center; }
.sy li > b { font-size: 15px; font-weight: 900; margin-bottom: 4px; }
.sy-b { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px 2px; padding: 5px 2.5px 6px; background: #0a0d1c; }
.sy li:nth-child(even) .sy-b { background: #171c36; }
.sy i { height: clamp(7px, 1.25svh, 12px); background: #f2c94c; cursor: pointer; }
.sy li.top i { background: #f07b5a; }
.sy i:hover { background: #fff; }
.sy li > span { padding: 7px 0 12px; background: #0a0d1c; color: #fff; font-size: 9px; font-weight: 800; }
@media (min-width: 960px) {
  .sy { padding: 40px var(--mx) 0; }
  .sy li > b { font-size: 26px; }
  .sy-b { grid-template-columns: repeat(3, 1fr); gap: 7px 6px; padding: 11px 8px 14px; }
  .sy i { height: clamp(12px, 1.9svh, 19px); }
  .sy li > span { padding: 10px 0 22px; font-size: 15px; }
}
</style>

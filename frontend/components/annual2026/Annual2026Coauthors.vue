<template>
  <!-- 合著关系：头像是作者，一起写过作品就连线；坐标在生成数据时算好 -->
  <div class="co">
    <div v-for="g in LAYOUTS" :key="g" class="co-g" :class="g" :style="{ aspectRatio: `${net[g].w} / ${net[g].h}`, '--r': net[g].w / net[g].h }" data-tip @pointerleave="on = -1">
      <svg :viewBox="`0 0 ${net[g].w} ${net[g].h}`" aria-hidden="true">
        <line v-for="(e, i) in net.edges" :key="i" :x1="net[g].at[e[0]]![0]" :y1="net[g].at[e[0]]![1]" :x2="net[g].at[e[1]]![0]" :y2="net[g].at[e[1]]![1]" :stroke-width="Math.min(7, 1 + e[2] * .5)" :class="{ on: on === e[0] || on === e[1], dim: on >= 0 && on !== e[0] && on !== e[1] }" />
      </svg>
      <NuxtLink v-for="(p, i) in net.people" :key="p.wid ?? i" :to="p.wid ? `/user/${p.wid}` : '/'" target="_blank" :aria-label="p.name" :class="{ dim: on >= 0 && on !== i && !near.has(i) }" :style="{ left: `${(net[g].at[i]![0] / net[g].w) * 100}%`, top: `${(net[g].at[i]![1] / net[g].h) * 100}%`, width: `${(net[g].at[i]![2] * 200) / net[g].w}%` }" @pointerenter="on = i" @pointermove="onMove($event, () => card(i))" @pointerleave="on = -1; onLeave()">
        <img v-if="p.wid && !bad.has(p.wid)" :src="`/api/avatar/${p.wid}`" alt="" loading="lazy" decoding="async" draggable="false" @error="bad.add(p.wid)"><span v-else>{{ Array.from(p.name)[0] }}</span>
      </NuxtLink>
      <Annual2026Tip :tip="tip" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { A26Coauthors } from '~/composables/useAnnual2026'
import { useAnnual2026Tip } from '~/composables/useAnnual2026Tip'

const props = defineProps<{ net: A26Coauthors }>()
const { tip, onMove, onLeave } = useAnnual2026Tip()
const LAYOUTS = ['tall', 'wide'] as const
const bad = reactive(new Set<number>())
const on = ref(-1)
const near = computed(() => new Set(props.net.edges.flatMap(e => (e[0] === on.value ? [e[1]] : e[1] === on.value ? [e[0]] : []))))
function card(i: number) {
  const p = props.net.people[i]!
  return { t: p.name, s: `和 ${p.d} 人合作过`, v: `${p.n} 篇` }
}
</script>

<style scoped>
.co { flex: 1; min-width: 0; padding: 16px 5px 48px; display: flex; flex-direction: column; justify-content: center; }
.co-g { position: relative; width: 100%; }
.co-g.wide { display: none; }
.co svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.co line { stroke: #0e0e0e; opacity: .5; transition: opacity .15s; }
.co line.on { opacity: 1; }
.co line.dim { opacity: .12; }
.co a { position: absolute; aspect-ratio: 1; transform: translate(-50%, -50%); transition: opacity .15s; }
.co a:hover { z-index: 2; }
.co a.dim { opacity: .3; }
.co img, .co a > span { display: block; width: 100%; height: 100%; box-sizing: border-box; border-radius: 50%; border: 1.5px solid #0e0e0e; background: #fff; object-fit: cover; }
.co a > span { display: grid; place-items: center; font-size: 11px; font-weight: 900; color: #0e0e0e; }
@media (min-width: 960px) {
  .co { padding: 20px 40px 24px 0; }
  .co-g.tall { display: none; }
  .co-g.wide { display: block; width: min(100%, calc(min(100svh - 104px, 860px) * var(--r))); margin: 0 auto; }
  .co img, .co a > span { border-width: 2px; }
}
</style>

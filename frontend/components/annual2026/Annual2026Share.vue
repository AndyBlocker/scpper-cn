<template>
  <!-- 分享图：选一张，保存、分享或复制 -->
  <div class="sh" :class="{ titled: $slots.default }">
    <div v-if="$slots.default" class="sh-t"><slot /></div>
    <div class="sh-tabs" role="tablist" aria-label="选择图片">
      <button v-for="c in cards" :key="c.key" type="button" role="tab" :aria-selected="c.key === cur" @click="cur = c.key">{{ c.label }}</button>
    </div>
    <figure class="sh-img" :aria-busy="!ready">
      <img v-if="url" :src="url" :alt="`${name} 的 2026 年度总结：${label}`" width="1080" height="1440">
    </figure>
    <div class="sh-act">
      <button v-if="canShare" type="button" class="pill solid" :disabled="!ready" @click="share">分享图片</button>
      <a v-else class="pill solid" :class="{ off: !ready }" :href="ready ? url : undefined" :download="file">保存图片</a>
      <button v-if="canCopy" type="button" class="pill line" :disabled="!ready" @click="copyImage">{{ copied === 'img' ? '图片已复制' : '复制图片' }}</button>
      <button type="button" class="pill line" @click="copyLink">{{ copied === 'link' ? '链接已复制' : '复制链接' }}</button>
      <p v-if="touch && !canShare" class="sh-tip">长按图片也能保存</p>
      <input v-if="manual" class="sh-link" type="text" readonly :value="link" aria-label="个人页链接" @focus="($event.target as HTMLInputElement).select()">
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { A26CardKey } from '~/utils/annual2026Card'

const props = defineProps<{
  cards: { key: A26CardKey; label: string }[]
  start?: A26CardKey
  name: string
  link: string
  make: (key: A26CardKey) => Promise<Blob | null>
  copyText: (text: string) => Promise<boolean>
}>()

const pickStart = () => props.cards.find(c => c.key === props.start)?.key || props.cards[0]?.key || 'all'
const cur = ref<A26CardKey>(pickStart())
const label = computed(() => props.cards.find(c => c.key === cur.value)?.label || '')
const file = computed(() => `SCP-CN-2026-${props.name}-${label.value}.png`)
const url = ref('')
/** 图片是不是当前选中的那张；换图时先停用按钮，免得存到上一张 */
const ready = ref(false)
const canShare = ref(false)
const canCopy = ref(false)
const touch = ref(false)
const copied = ref<'' | 'img' | 'link'>('')
const manual = ref(false)
let blob: Blob | null = null
let seq = 0

async function show() {
  const n = ++seq
  ready.value = false
  const next = await props.make(cur.value)
  if (n !== seq) return
  if (url.value) URL.revokeObjectURL(url.value)
  blob = next
  url.value = next ? URL.createObjectURL(next) : ''
  ready.value = !!next
}
watch(cur, show)
watch(() => props.make, () => { manual.value = false; if (!props.cards.some(c => c.key === cur.value)) cur.value = pickStart(); show() })

onMounted(() => {
  touch.value = window.matchMedia('(pointer: coarse)').matches
  // 嵌在 Wikidot 的 iframe 里时，没有授权就不能调用系统分享和图片剪贴板
  const framed = window.self !== window.top
  const policy = (document as Document & { featurePolicy?: { allowsFeature: (f: string) => boolean } }).featurePolicy
  try { canShare.value = touch.value && (!framed || !!policy?.allowsFeature('web-share')) && !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }) } catch { canShare.value = false }
  canCopy.value = !touch.value && !framed && 'ClipboardItem' in window && !!navigator.clipboard?.write
  show()
})
onBeforeUnmount(() => { seq++; if (url.value) URL.revokeObjectURL(url.value) })

function done(k: 'img' | 'link') {
  copied.value = k
  setTimeout(() => { if (copied.value === k) copied.value = '' }, 2000)
}
async function share() {
  if (!blob) return
  try { await navigator.share({ files: [new File([blob], file.value, { type: 'image/png' })] }) } catch (e) {
    if ((e as Error).name !== 'AbortError') canShare.value = false // 系统不让分享时改成保存
  }
}
async function copyImage() {
  if (!blob) return
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); done('img') } catch { canCopy.value = false }
}
async function copyLink() {
  if (await props.copyText(props.link)) done('link')
  else manual.value = true
}
</script>

<style scoped>
.sh { display: grid; gap: 18px; }
.sh-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.sh-tabs button { height: 40px; padding: 0 16px; border: 2px solid currentColor; border-radius: 999px; background: transparent; color: inherit; font-family: var(--a26-disp); font-size: 15px; font-weight: 900; white-space: nowrap; cursor: pointer; }
.sh-tabs button[aria-selected='true'] { background: #F2C94C; border-color: #F2C94C; color: #0E0E0E; }
.sh-img { margin: 0; aspect-ratio: 3 / 4; width: 100%; max-width: 460px; background: rgba(255, 255, 255, .08); }
.sh-img img { display: block; width: 100%; height: 100%; }
.sh-act { display: flex; flex-wrap: wrap; gap: 10px; }
.sh-act .pill { flex: 1 1 auto; }
.sh-tip { flex: 1 0 100%; margin: 0; font-size: 13px; font-weight: 700; opacity: .8; }
.sh-link { box-sizing: border-box; width: 100%; height: 48px; padding: 0 16px; border: 2px solid currentColor; border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 15px; }
@media (min-width: 960px) {
  .sh { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto 1fr; column-gap: clamp(48px, 6vw, 96px); }
  .sh.titled { grid-template-rows: auto auto 1fr; }
  .sh.titled .sh-img { grid-row: 1 / span 3; }
  .sh-t { padding: 8px 0 14px; }
  .sh-tabs { gap: 10px; }
  .sh-tabs button { height: 48px; padding: 0 22px; font-size: 18px; }
  .sh-img { grid-column: 2; grid-row: 1 / span 2; width: auto; max-width: none; height: min(80svh, 860px); }
  .sh-act { align-content: start; align-items: flex-start; }
  .sh-act .pill { flex: none; }
}
</style>

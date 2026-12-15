<template>
  <form class="a26-pick" role="search" @submit.prevent="submitTop">
    <label class="a26-pick-label" for="a26-user-input">查看某位用户的 2026</label>
    <div class="a26-pick-row">
      <div class="a26-pick-field">
        <input
          id="a26-user-input"
          v-model="query"
          type="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="输入 Wikidot 用户名"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="open"
          aria-controls="a26-user-list"
          :aria-activedescendant="open && results[hi] ? `a26-opt-${hi}` : undefined"
          @keydown.down.prevent="move(1)"
          @keydown.up.prevent="move(-1)"
          @keydown.esc="open = false"
          @blur="onBlur"
          @focus="open = results.length > 0"
        >
        <ul v-if="open" id="a26-user-list" class="a26-pick-list" role="listbox">
          <li
            v-for="(r, i) in results"
            :id="`a26-opt-${i}`"
            :key="r.wikidotId"
            role="option"
            :aria-selected="i === hi"
            :class="{ hi: i === hi }"
            @mousedown.prevent="choose(r)"
            @mouseenter="hi = i"
          >
            {{ r.displayName }}
          </li>
        </ul>
      </div>
      <button type="submit" class="a26-btn" :disabled="busy || !query.trim()">{{ busy ? '查找中…' : '生成' }}</button>
      <button v-if="myWid" type="button" class="a26-btn ghost" :disabled="busy" @click="emit('pick', { wikidotId: myWid, displayName: '' })">看我的</button>
    </div>
    <p v-if="message" class="a26-pick-msg" role="status">{{ message }}</p>
  </form>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'

interface Hit { wikidotId: number; displayName: string }
defineProps<{ busy?: boolean; message?: string | null; myWid?: number | null }>()
const emit = defineEmits<{ (e: 'pick', v: Hit): void }>()
const { $bff } = useNuxtApp()

const query = ref('')
const results = ref<Hit[]>([])
const open = ref(false)
const hi = ref(0)
let timer: ReturnType<typeof setTimeout> | null = null
let seq = 0

async function search(q: string) {
  const my = ++seq
  try {
    const res = await ($bff as any)('/search/users', { params: { query: q, limit: 6, includeTotal: 'false' } })
    if (my !== seq) return
    const rows = Array.isArray(res?.results) ? res.results : []
    results.value = rows.filter((r: any) => r?.wikidotId).map((r: any) => ({ wikidotId: Number(r.wikidotId), displayName: String(r.displayName || r.wikidotId) }))
    hi.value = 0
    open.value = results.value.length > 0
  } catch {
    if (my === seq) { results.value = []; open.value = false }
  }
}

watch(query, (q) => {
  if (timer) clearTimeout(timer)
  const t = q.trim()
  if (t.length < 1) { results.value = []; open.value = false; return }
  timer = setTimeout(() => search(t), 220)
})

function move(d: number) {
  if (!results.value.length) return
  open.value = true
  hi.value = (hi.value + d + results.value.length) % results.value.length
}
function choose(r: Hit) {
  open.value = false
  query.value = r.displayName
  emit('pick', r)
}
async function submitTop() {
  const t = query.value.trim()
  if (!t) return
  if (open.value && results.value[hi.value]) return choose(results.value[hi.value])
  await search(t)
  const exact = results.value.find(r => r.displayName.toLowerCase() === t.toLowerCase())
  if (exact || results.value.length === 1) choose(exact || results.value[0])
}
function onBlur() { setTimeout(() => { open.value = false }, 120) }
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })
</script>

<style scoped>
.a26-pick { display: grid; gap: 8px; max-width: 560px; }
.a26-pick-label { font-family: var(--a26-mono); font-size: 12px; letter-spacing: .06em; color: var(--a26-mute); }
.a26-pick-row { display: flex; gap: 8px; flex-wrap: wrap; }
.a26-pick-field { position: relative; flex: 1 1 220px; min-width: 0; }
input { width: 100%; height: 44px; padding: 0 14px; border-radius: 4px; border: 1px solid var(--a26-ink2); background: var(--a26-sheet); color: var(--a26-ink); font: inherit; font-size: 16px; }
input:focus-visible { outline: 2px solid var(--a26-data); outline-offset: 1px; }
.a26-pick-list { position: absolute; z-index: 5; left: 0; right: 0; top: calc(100% + 4px); margin: 0; padding: 4px; list-style: none; background: var(--a26-sheet); border: 1px solid var(--a26-rule); border-radius: 4px; box-shadow: 0 10px 30px rgba(0,0,0,.14); }
.a26-pick-list li { padding: 8px 10px; border-radius: 3px; cursor: pointer; font-size: 14px; color: var(--a26-ink); }
.a26-pick-list li.hi { background: var(--a26-h1); }
.a26-pick-msg { margin: 0; font-size: 13px; color: var(--a26-stamp); }
</style>

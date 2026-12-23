import { onBeforeUnmount, onMounted, ref } from 'vue'

/** 图形上的提示框：鼠标悬停就显示，点一下打开页面；触屏先点出提示框，再点提示框里的链接 */
/** to 省略时只显示，不能点开 */
export interface A26TipData { t: string; s?: string; v?: string; to?: string }
export function useAnnual2026Tip() {
  const tip = ref<(A26TipData & { x: number; y: number; below: boolean }) | null>(null)
  let mouse = true
  // 触屏轻点不会先触发 pointermove，要在按下时就分清是鼠标还是手指
  const onDown = (ev: PointerEvent) => { mouse = ev.pointerType === 'mouse' }
  onMounted(() => window.addEventListener('pointerdown', onDown, { capture: true, passive: true }))
  onBeforeUnmount(() => window.removeEventListener('pointerdown', onDown, { capture: true }))
  function show(ev: PointerEvent | MouseEvent, d: A26TipData | null) {
    const host = (ev.currentTarget as HTMLElement).closest<HTMLElement>('[data-tip]')
    const box = host?.getBoundingClientRect()
    if (!d || !host || !box) { tip.value = null; return }
    // 外层可能按屏幕高度缩小过，屏幕坐标要换回容器自己的坐标
    const z = box.width / host.offsetWidth || 1
    const x = (ev.clientX - box.left) / z
    const y = (ev.clientY - box.top) / z
    tip.value = { ...d, x: Math.max(8, Math.min(host.offsetWidth - 8, x)), y, below: ev.clientY < 190 }
  }
  return {
    tip,
    onMove(ev: PointerEvent, pick: (ev: MouseEvent) => A26TipData | null) {
      mouse = ev.pointerType === 'mouse'
      if (mouse) show(ev, pick(ev))
    },
    onLeave() { if (mouse) tip.value = null },
    onClick(ev: MouseEvent, pick: (ev: MouseEvent) => A26TipData | null) {
      const d = pick(ev)
      if (mouse && d?.to) window.open(d.to, '_blank', 'noopener')
      else if (!mouse) show(ev, d)
    }
  }
}

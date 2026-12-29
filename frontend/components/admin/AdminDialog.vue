<template>
  <dialog ref="el" class="ad-dialog" :aria-labelledby="heading" @cancel.prevent="close">
    <header class="ad-row"><h2 :id="heading">{{ title }}</h2>
      <button type="button" class="ad-icon" aria-label="关闭" :disabled="busy" @click="close"><X :size="18" /></button>
    </header>
    <div class="ad-stack ad-dialog-body">
      <slot />
      <p v-if="error" ref="errorText" role="alert" class="ad-msg bad">{{ error }}</p>
    </div>
    <footer v-if="$slots.footer" class="ad-actions"><slot name="footer" /></footer>
  </dialog>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next'
const props = defineProps<{ title: string; error?: string; busy?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const heading = useId()
const el = ref<HTMLDialogElement>()
const errorText = ref<HTMLElement>()
watch(() => props.error, () => errorText.value?.scrollIntoView({ block: 'nearest' }), { flush: 'post' })
function close() { if (!props.busy) emit('close') }
onMounted(() => el.value?.showModal())
onBeforeUnmount(() => el.value?.close())
</script>

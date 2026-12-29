<template>
  <div class="ad-row ad-pager">
    <span>共 {{ total }} 条 · 第 {{ Math.floor(offset / limit) + 1 }} 页</span>
    <div class="ad-actions">
      <button type="button" class="ad-btn" :disabled="disabled || !offset" @click="$emit('page', Math.max(0, offset-limit))">上一页</button>
      <button type="button" class="ad-btn" :disabled="disabled || offset + limit >= total" @click="$emit('page', offset+limit)">下一页</button>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ offset: number; total: number; limit?: number; disabled?: boolean }>(), { limit: 20 })
defineEmits<{ page: [offset: number] }>()
</script>

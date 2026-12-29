<template>
  <section class="ad-surface ad-pad ad-stack">
    <div class="ad-row">
      <h2>调整 Token 余额</h2>
      <div class="ad-tabs">
        <button :aria-pressed="!all" :disabled="busy" @click="switchTo(false)">单个账号</button>
        <button :aria-pressed="all" :disabled="busy" @click="switchTo(true)">全部钱包</button>
      </div>
    </div>
    <p v-if="notice" class="ad-msg ok" role="status">{{ notice }}</p>
    <form class="ad-stack" @submit.prevent="check">
      <fieldset :disabled="busy" class="ad-stack">
        <p v-if="all" class="ad-msg bad">此操作会影响所有已有钱包。请先预览账户数量与总变动额。</p>
        <label v-else class="ad-field">站内账号 ID 或邮箱<input v-model.trim="form.target" class="ad-input" required placeholder="请勿填写 Wikidot ID"></label>
        <div class="ad-grid">
          <label class="ad-field">每个钱包增减的 Token<input v-model.number="form.delta" class="ad-input" type="number" required min="-1000000000" max="1000000000" placeholder="正数发放，负数扣减"></label>
          <label class="ad-field">操作原因<input v-model.trim="form.reason" class="ad-input" maxlength="200" placeholder="记录在钱包流水中" required></label>
        </div>
        <label class="ad-field">用户可见消息（选填）<textarea v-model.trim="form.message" class="ad-input" rows="3" maxlength="2000" /></label>
        <label v-if="Number(form.delta) < 0" class="ad-check"><input v-model="form.allowNegative" type="checkbox">允许扣减后余额为负</label>
      </fieldset>
      <p v-if="error && !preview" class="ad-msg bad" role="alert">{{ error }}</p>
      <div><button class="ad-btn primary" :disabled="busy">预览余额变动</button></div>
    </form>
    <AdminDialog v-if="preview" title="确认钱包调整" :busy="busy" :error="error" @close="cancel">
      <p v-if="preview.user">{{ preview.user.email }} · {{ preview.user.displayName || preview.user.id }}</p>
      <strong>{{ preview.total }} 个钱包，每个 {{ Number(form.delta) > 0 ? '+' : '' }}{{ form.delta }} Token</strong>
      <p v-if="preview.willCreate" class="ad-msg">该账号尚无钱包，确认时会先创建钱包并发放初始余额。</p>
      <p v-if="preview.balance != null">余额将由 {{ preview.balance }} 变为 {{ preview.balance + Number(form.delta) }}。</p>
      <p v-else>总变动额 {{ (preview.total * Number(form.delta)).toLocaleString() }} Token</p>
      <p class="ad-msg">操作原因 {{ form.reason }}</p>
      <p v-if="Number(form.delta) < 0 && preview.insufficient" class="ad-msg bad">调整后有 {{ preview.insufficient }} 个钱包余额为负。{{ form.allowNegative ? '你已允许负余额。' : '请取消并检查扣减额。' }}</p>
      <label v-if="all" class="ad-field">输入“全部钱包”确认范围<input v-model="confirmText" class="ad-input" autocomplete="off"></label>
      <template #footer>
        <button class="ad-btn" :disabled="busy" @click="cancel">取消</button>
        <button class="ad-btn danger" :disabled="busy || !preview.total || (Number(form.delta) < 0 && !!preview.insufficient && !form.allowNegative) || (all && confirmText !== '全部钱包')" @click="apply">确认调整</button>
      </template>
    </AdminDialog>
  </section>
</template>

<script setup lang="ts">
type Preview = { requestId: string; willCreate?: boolean; user?: { email: string; displayName: string; id: string }; balance?: number; total: number; insufficient: number }
const { api, save, busy, notice, error } = useAdmin()
const all = ref(false)
const preview = ref<Preview>()
const confirmText = ref('')
const blank = { target: '', delta: '' as string | number, reason: '', message: '', allowNegative: false }
const form = reactive({ ...blank })
function cancel() { preview.value = undefined; error.value = confirmText.value = '' }
function switchTo(value: boolean) {
  if (value === all.value) return
  cancel()
  notice.value = ''
  all.value = value
  Object.assign(form, blank)
}
function payload() {
  const email = form.target.includes('@')
  return { scope: all.value ? 'all' : 'user', userId: !all.value && !email ? form.target : undefined,
    email: !all.value && email ? form.target : undefined, delta: Number(form.delta), reason: form.reason, message: form.message || undefined,
    allowNegative: Number(form.delta) < 0 && form.allowNegative }
}
function check() {
  return save(async () => {
    if (!Number.isInteger(form.delta) || !form.delta) { error.value = '请填写非零整数。'; return }
    preview.value = await api<Preview>('/gacha/admin/wallets/preview', { method: 'POST', body: payload() })
  })
}
function apply() {
  return save(async () => {
    if (!preview.value || (all.value && confirmText.value !== '全部钱包')) return
    const result = await api<{ updated?: number; wallet?: { balance: number } }>('/gacha/admin/wallets/adjust', {
      method: 'POST', headers: { 'x-idempotency-key': preview.value.requestId },
      body: { ...payload(), userId: preview.value.user?.id, email: undefined, expectedCount: preview.value.total, expectedBalance: preview.value.balance }
    })
    notice.value = result.wallet ? '已调整余额，当前为 ' + result.wallet.balance + ' Token。' : '已调整 ' + result.updated + ' 个钱包。'
    cancel()
    all.value = false
    Object.assign(form, blank)
  })
}
</script>

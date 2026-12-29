const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const origin = process.env.ADMIN_TEST_BASE_URL || 'http://127.0.0.1:19876'
const user = { id: 'operator', email: 'operator@example.invalid', displayName: '验收管理员', linkedWikidotId: 22001, lastLoginAt: null }
const date = '2026-12-28T15:00:00.000Z'

async function run() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH })
  try {
    const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 } })
    page.setDefaultTimeout(8000)
    const errors = []
    const requests = []
    let denied = false
    page.on('pageerror', err => errors.push(err.message))
    await page.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      if (!url.pathname.startsWith('/api/')) return request.method() === 'GET' ? route.continue() : route.abort()
      const path = url.pathname.slice(4)
      const json = (data, status = 200) => route.fulfill({ json: data, status })
      if (path === '/auth/me') return json({ ok: true, user })
      if (path.startsWith('/admin') || path.startsWith('/gacha/admin')) {
        requests.push({ path, method: request.method(), user: request.headers()['x-scpper-expected-user-id'], body: request.postDataJSON() })
      }
      if (path === '/admin/session') return denied ? json({ error: 'forbidden' }, 403) : json({ ok: true, id: user.id })
      if (path === '/admin/accounts') return json({
        items: [{ ...user, status: 'ACTIVE', createdAt: date }], total: 1,
        overview: { totalUsers: 1, boundUsers: 1, pendingUsers: 0 }
      })
      if (path === '/admin/events') return json({ items: [{ id: 'a', title: '活动样例', startsAt: date, endsAt: date, isPublished: false }] })
      if (path === '/forums/threads/72') return json({ posts: [{ id: 74, floor: 2 }] })
      if (path === '/admin/moderation/preview') return json({
        postId: 74, threadId: 72, author: '本人', label: '讨论', replies: 1, excerpt: '<b>纯文本</b>'
      })
      if (path === '/admin/moderation' && request.method() === 'POST') return json({ id: 12 }, 201)
      if (path === '/admin/moderation') return json({ items: [], total: 0 })
      if (path === '/admin/moderation/forum/preview') return json({
        items: [0, 1, 0].map((others, i) => ({
          id: i + 1, title: '标题 ' + (i + 1), category: '讨论', createdAt: date,
          posts: others, others, hidden: i === 2, isDeleted: false
        })), total: 3
      })
      if (path === '/admin/moderation/forum/apply') return json({ items: [{ id: 1, forumThreadId: 1 }] }, 201)
      if (path === '/gacha/admin/wallets/preview') return json({ total: 10, insufficient: 2, requestId: 'test' })
      return json({})
    })

    const button = name => page.getByRole('button', { name, exact: true })
    const go = path => page.goto(origin + '/admin' + path)
    await go('')
    await button('详情').click()
    await page.getByText('查看该用户发起的讨论串', { exact: false }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText('标题 1').waitFor()
    await button('选中本页仅涉及发起人的串').click()
    const boxes = dialog.getByRole('checkbox')
    assert.equal(await boxes.nth(0).isChecked(), true)
    assert.equal(await boxes.nth(1).isChecked(), false)
    assert.equal(await boxes.nth(2).isDisabled(), true)
    await page.getByLabel('管理原因').fill('测试')
    await button('预览影响范围').click()
    assert.ok(!requests.some(r => r.path.endsWith('/apply')))
    await button('确认隐藏').click()
    await page.getByText('隐藏规则已生效。').waitFor()
    assert.deepEqual(requests.find(r => r.path.endsWith('/apply')).body, { authorId: 22001, threadIds: [1], reason: '测试' })
    await button('新增规则').click()
    await page.getByRole('radio', { name: /单条回复/ }).check()
    await page.getByLabel('回复 ID 或链接').fill('/forums/t/72#2')
    await page.getByLabel('管理原因').fill('复核单条回复')
    await button('预览影响范围').click()
    await dialog.getByText(/<b>纯文本<\/b>/).waitFor()
    await button('确认隐藏').click()
    await dialog.waitFor({ state: 'detached' })
    assert.deepEqual(requests.find(r => r.path === '/admin/moderation' && r.method === 'POST').body,
      { type: 'FORUM_POST', forumPostId: 74, reason: '复核单条回复' })
    await go('/events')
    await page.getByText('活动样例').waitFor()
    await button('编辑').click()
    assert.equal(await page.getByLabel('开始日期').inputValue(), '2026-12-28')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    await go('/gacha?tab=wallet')
    await button('全部钱包').click()
    await page.getByLabel('每个钱包').fill('-50')
    await page.getByLabel('操作原因').fill('测试')
    await button('预览余额变动').click()
    await page.getByLabel('确认范围').fill('全部钱包')
    assert.equal(await button('确认调整').isDisabled(), true)
    assert.ok(!requests.some(r => r.path.endsWith('/adjust')))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    denied = true
    const count = requests.length
    await go('/events')
    await page.getByText('当前账号没有管理权限。').waitFor()
    assert.deepEqual(requests.slice(count).map(r => r.path), ['/admin/session'])
    assert.ok(requests.every(r => r.user === user.id))
    assert.deepEqual(errors, [])
    console.log('Admin workflows passed')
  } finally {
    await browser.close()
  }
}
run().catch(err => { console.error(err); process.exitCode = 1 })

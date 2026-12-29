# 管理中心使用和验收

管理中心沿用网站登录和 user-backend 的管理员名单。各页面共享 `frontend/pages/admin.vue` 和 `useAdmin`。入口以 `GET /admin/session` 返回的账号 ID 校验本地登录状态。服务端对每个管理请求独立鉴权。会话失效、身份错配或缺少管理员权限时，页面退出管理视图。写操作不自动重试。

| 入口 | 可用操作 | 需要复核的内容 |
| --- | --- | --- |
| `/admin` | 账号统计、搜索、按状态和绑定关系筛选、详情、绑定、换绑、解绑 | 绑定前查看 Wikidot 身份和占用账号。替换当前绑定和从另一账号转移分开确认。账号详情可进入发起人讨论串复核。 |
| `/admin/moderation` | 页面、用户修订、单条修订、讨论串和单条回复的预览、处理和解除 | 参考[公开内容隐藏规则](content-moderation.md)。新增目标需由管理员确认。 |
| `/admin/events` | 搜索、草稿、Markdown 预览、发布、撤下、编辑、删除 | 日期按东八区显示。编辑时保留没有改动的原始时间。旧表单与当前记录冲突时需刷新。 |
| `/admin/gacha?tab=cards` | 搜索、标签和稀有度筛选、新增和编辑卡片、删除检查、批量调权 | 批量操作跨越全部匹配页，跳过已退役的卡片。存在资产或历史记录的卡片可能无法删除。 |
| `/admin/gacha?tab=pool` | 常驻池状态、时间和按稀有度的抽取返还 | 固定抽取消耗与分解基础值只读。单卡正数返还优先于稀有度配置。 |
| `/admin/gacha?tab=boosts` | 标签匹配、倍率、时间范围、启用、停用、删除 | 留空包含标签会扩大加成范围，请核对排除标签。 |
| `/admin/gacha?tab=wallet` | 按站内 ID 或邮箱调整单个账号，或调整全部已有钱包 | 首次创建钱包时计入系统初始余额。全部钱包操作需要输入确认文字。负余额另行授权。 |
| `/admin/gacha?tab=stats` | 按近 7 天、近 30 天、全部时间查看统计 | 订单数按抽取请求计算，稀有度按抽取张数计算。热门卡片和标签只取时段内最近 2,000 张。 |

## 接口变动

- 账号列表新增 `status`、`binding`、`linkedId` 和待验证计数。管理页面提交 `expectedLinkedId`，换绑时同时提交 `expectedOwnerId`。服务端在固定收藏归属之前核对管理员所见状态，固定后在原事务中再次检查。CLI 仍可沿用现有参数。
- 编辑、改变发布状态和删除活动时传入列表返回的 `updatedAt` 作为 `expectedUpdatedAt`。更新仅传部分日期时也会检查完整区间。版本冲突返回 409。
- `POST /gacha/admin/cards/batch-adjust` 使用 `preview: true` 取得命中数、变化数、退役数和 `selection`。提交时使用相同的筛选与调整参数，带上 `selection`，去掉预览标记。选中范围或权重已变化时返回 409。权重写入在同一事务内核对原值。
- `POST /gacha/admin/wallets/preview` 只读取目标信息，返回 `requestId`、钱包数、余额不足数及单个钱包的调整前余额。管理页面调用 `POST /gacha/admin/wallets/adjust` 时，使用该 `requestId` 作为必填的 `X-Idempotency-Key`，并发送 `expectedCount` 或 `expectedBalance`。同次重试沿用原键，复用已有抽卡幂等记录机制。新调整应重新预览。全部钱包按确认时存在的钱包执行，数量发生变化需要重新预览。
- 更新 BFF、用户服务和前端时需协调上述接口变动。旧版批量调权或钱包请求缺少确认信息会被拒绝。分析库迁移顺序见[隐藏规则的上线与验证](content-moderation.md#上线与验证)。

## 回归验证

1. 在隔离 worktree 和测试数据库完成迁移，验证管理员、普通用户与无登录状态。浏览器回归使用 `frontend` 的 `npm run test:admin`，要求已启动本地前端并安装 Playwright Chromium，默认地址为 `http://127.0.0.1:19876`，可用 `ADMIN_TEST_BASE_URL` 覆盖。测试拦截浏览器的 API 请求，不需要管理员 Cookie。
2. 在 `user-backend` 运行 `npm run test:admin` 和 `npm run test:auth-cache`。覆盖钱包预览、卡片调权、已变化绑定的拒绝、身份切换和缓存失效。
3. 在 `bff` 按[内容管理测试说明](content-moderation.md#运维与测试)配置测试库，运行 `npm test -- --runInBand`。验证公开查询、搜索、缓存、通知、计数和独立解除。
4. 在隔离环境验证真实代理链路时，确保本地前端来源在测试用户服务的 `CORS_ALLOWED_ORIGINS` 中，内部请求和数据库连接指向测试环境。生产上线前按仓库流程完成 PR 和交叉审查。

# 公开内容隐藏规则

管理员从 **管理中心 → 内容管理** 进入 `/admin/moderation`。新增时粘贴 SCPper-CN 链接或输入 Wikidot ID，填写原因，预览命中范围后确认。可按目标 ID、类型和状态查找规则。解除时再确认一次，创建和解除都保留操作人及时间。原因和预览仅对管理员开放，建议避免在原因里复述原文。

| 规则 | 目标 | 公开效果 |
| --- | --- | --- |
| 整个页面 `PAGE` | Wikidot 页面 ID | 搜索、推荐、页面列表及关联讨论不再列出该页，详情、历史和源码不可访问。已有收藏显示「该页面不可用」，仍可移除。 |
| 用户的全部修订 `USER_REVISION` | Wikidot 用户 ID | 隐藏该用户过去及以后同步的修订、编辑说明及关联修订源码。保留用户资料、投票及署名。 |
| 单条修订 `REVISION` | Wikidot 页面 ID 和 Wikidot 修订 ID | 隐藏该修订在各页面快照中的副本。修订 ID 使用修订接口的 `wikidotId`，不要填内部 `revisionId`。 |
| 讨论串 `FORUM_THREAD` | 讨论串 ID | 隐藏该串及其已有和今后的回复，包括未关联页面且没有已存档帖子的串。该作者以后创建的其他讨论串不受影响。 |
| 单条回复 `FORUM_POST` | Wikidot 帖子 ID | 屏蔽该回复的标题、作者、正文和原帖链接，保留楼层及子回复。搜索、最近回复、用户发帖、关联提醒不再返回被屏蔽的内容。 |

多条规则取并集。解除某条规则只会恢复没有被其他规则覆盖的内容。预览按页面和 Wikidot 修订 ID 去重，包含已被其他规则覆盖的记录。公开修订列表和总数在相同的版本范围、筛选条件下计算。`scope=all` 沿用逐快照计数，因此可能比预览多。

**如果当前正文仍含违规信息，应添加整页规则。** 修订规则不会回滚文章、改写其他人引用的文字，或删除 Wikidot 原站内容。同步、归档、站点历史统计和离线汇总保留原始口径。已发送的通知、已保存的副本和外部缓存无法通过这套规则收回。

## 只处理一条回复

在“新增规则”中选择“单条回复”。可输入原帖 ID、本站楼层链接 `/forums/t/72#2`、带 `?postId=74` 的本站链接或 Wikidot 的 `#post-74` 原帖链接。只填数字时使用帖子 ID。楼层链接在预览时解析成帖子 ID，确认时固定使用预览中的 ID。核对讨论串、作者和纯文本摘要后再提交。

讨论详情显示原楼层和固定隐藏提示，页数、定位及其他楼层的链接保持稳定。搜索和用户活动只统计公开回复。隐藏父帖后，子帖仍公开，自动显示的父帖作者会隐藏。其他人自行引用的文字需要单独复核。若整串或关联页面仍被隐藏，解除回复规则也不会公开该回复。

## 讨论串复核

1. 选择“复核讨论串”，按发起人的 Wikidot ID 或具体讨论串 ID 查询。账号详情中的链接会带入已绑定的 Wikidot ID，也可以直接使用 `/admin/moderation?author=22001`。仅打开管理页面不会新增规则。
2. 每次展示 50 个讨论串，按创建时间和 ID 倒序排列。可另开原串核对上下文。帖子数统计本地已存档且未删除的 ForumPost，可能与源站标注的回复数不同。没有存档正文时仍可能有公开标题。
3. 批量选择只勾选本页未隐藏、未删除，且未发现其他作者或身份不明帖子的串。存在这类帖子时应先确认连带影响，仍可逐串手动勾选。翻页和更换目标会清空选择。
4. 填写原因、预览并确认。每批最多 50 个明确的串号，服务端重新核对目标、可选的发起人和已隐藏状态，发现冲突整批拒绝。每个讨论串对应一条可独立解除的规则。批量处理并不会封禁发起人。
5. 页面规则自动覆盖关联讨论串。独立串规则不会连带隐藏页面。分类摘要保留同步时的分类规模，扣除当前被隐藏且未删除的串数及其记录的 postCount。分类列表、讨论搜索和详情通过公开视图过滤并计数。

## 上线与验证

1. 在包含现有业务表的分析库上依次应用 `20261229000000_content_moderation`、`20261229000100_initial_moderation_rules`、`20261229000150_add_forum_thread_enum`、`20261229000200_forum_thread_moderation`、`20261230000000_add_forum_post_enum`、`20261230000100_forum_post_moderation`、`20261230000200_moderation_visibility_edges`，再更新读取这些视图的进程。部署时在 `backend` 使用现有的 `npm run db:migrate:deploy`，事先核对待执行迁移和数据库连接。仅运行 Prisma 客户端生成或 `db push` 无法建立这些视图。使用独立数据库角色时，检查读取视图、读取规则表以及 BFF 写入规则和使用序列的权限。
2. 初始迁移只匹配本次核实的三个页面 ID，并检查各页的 `PAGE_CREATED` 记录。至少有一页符合创建者条件时，一并建立关联用户的修订规则。检查管理页中由 `migration:initial-moderation` 创建的记录，预期为三条整页规则和一条用户规则。缺少历史数据的实例可能只匹配部分目标，可以在同步后通过管理页补录。以后正常同步不会重新启用已解除的规则。后五项迁移只更新枚举、约束、索引、函数和视图，没有预置讨论串或单条回复规则。
3. 先更新 BFF，再更新 user-backend、后端通知任务及前端。两个服务需要匹配的 `BFF_INTERNAL_API_KEY`。求购搜索与卡片目录读取不到隐藏范围时会返回 503，已有卡片归属不变。BFF 调用 user-backend 的 `GET /admin/session`，沿用既有管理员名单和登录校验。用户服务不可用时拒绝管理操作。滚动发布时旧实例仍会返回旧结果，确保切换完成。如有独立的反向代理或 CDN 缓存，按部署配置清理受影响的响应。
4. 验证普通账号无法读取、创建或解除规则。使用包含已删除页面的搜索核对条目及总数，检查详情返回 404、正常文章仍可访问、用户修订和页面修订的列表与计数一致。验证恢复时优先使用隔离库中的测试条目。
5. 误操作可直接在管理页解除，无需删除原始记录或重算历史统计。回退到未实现该功能的旧版 BFF 会重新公开内容。

## 实现与维护

- 规则存放在分析库的 `ContentModerationRule`。新增公开接口时使用 `PublicPage`、`PublicPageVersion`、`PublicRevision`、`PublicSourceVersion` 等视图。历史快照源码读取使用 `PublicHistoryVersion`。已删除快照可缺少 Wikidot ID，整页规则通过 `Page.id` 关联全部快照。
- 修订和源码记录可能被同步器迁移到新快照。受隐藏源码修订影响的页面，只提供能确认属于公开修订的历史正文。缺少关联的旧快照可能随同隐藏。页面别名优先归属当前有效的公开页面。
- 站外通知首次发送和重试都检查来源是否公开且未读。修订提醒在可见范围变化时重设基线，同一轮新同步的修订可能不单独通知。
- PGroonga 打分和 `TABLESAMPLE` 需要访问原表，在候选集分页前排除 `HiddenPage`。离线生成的图谱节点、边及标签样例在返回前过滤。变更视图依赖的列时，在对应迁移中同步维护视图。
- 规则仅追加和解除。BFF 以记录数加已解除数区分缓存版本，覆盖 Redis、进程内缓存和进行中的加载。不要直接改写目标或删除规则。读写库规则版本不一致时暂时返回 503，防止把旧结果写入新缓存。
- 管理 API 位于 `/api/admin/moderation`。支持 `GET /`、`POST /preview`、`POST /`、`POST /:id/revoke`、`POST /forum/preview` 和 `POST /forum/apply`。讨论串查询只接受 `authorId` 或 `threadId` 之一及可选的 `offset`。确认提交 `threadIds`、`reason` 和查询时的 `authorId`（如有）。写操作使用 JSON，操作人取自已验证的会话。

## 运维与测试

在 `bff` 目录使用 CLI 前先确认 `DATABASE_URL` 指向正确的分析库。CLI 直接使用数据库权限，审计记录使用本地系统用户名。以下命令使用示例 ID。

```sh
npm run moderation -- list
npm run moderation -- preview PAGE 11001
npm run moderation -- preview FORUM_POST 74
npm run moderation -- preview USER_REVISION 22001
npm run moderation -- preview REVISION 11002 33002
npm run moderation -- add PAGE 11001 "测试原因"
npm run moderation -- revoke 1
```

运行 `npm test -- --runInBand tests/moderation.test.ts` 验证鉴权、参数和缓存。数据库集成测试另需提供 `MODERATION_TEST_DATABASE_URL`，指向专用的 `scpper_moderation_test` 空测试库，预先安装 PGroonga 并建立业务表、搜索索引和上述视图。执行 `npm test -- --runInBand tests/integration/moderation.test.ts`，测试在事务内创建并回滚样例数据。在 `backend` 使用同一专用测试库运行 `node --import tsx/esm --test tests/ModerationJobs.test.ts`，检查通知重试及修订计数基线。

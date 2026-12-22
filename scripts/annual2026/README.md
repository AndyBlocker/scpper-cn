# 2026 年度总结数据

```bash
A26_PYTHON=<venv>/bin/python bash scripts/annual2026/generate.sh 2026-12-25 <工作目录>
rsync -a --delete <工作目录>/out/annual2026/ bff/data/annual-summary/2026/   # 发布：BFF 直接读这个目录，不用重启
```

- 数据库只读（`q.sh` 强制 `default_transaction_read_only=on`）。全程约 6 分钟，其中关键词分词约 2 分钟。
- python 需要 numpy、pandas、scipy、jieba 0.42.1；做字体还要 fonttools、brotli。
- 截止日含当天；2025 年对比自动取同一月日。要等截止日过完、爬虫追平后再跑。
- `analysis/common.py` 顶部写了去重和时区口径。
- 改了页面文字或数据后，用 `make_display_font.py` 重做标题字体子集，否则新字会退回系统字体。随后跑 `make_display_font_ext.py`，把个人关键词多出来的字切成几个小字体（`display-ext.css` 按 `unicode-range` 按需加载）。
- 人工维护的部分：`gen_annual2026.py` 里的爬虫断档日、竞赛显示名、新词名单。

个人数据里与别人有关的字段只用 +1：
- `favAuthors`：今年 +1 最多的作者（≥3 篇）；`author.fans`：给 TA 今年的作品 +1 最多的人（≥3 篇）。
- `twin`：+1 作品集合的 idf 加权余弦相似度最高的人；双方各 ≥20 篇、重合 ≥10 篇、+1 数量相差不超过 3 倍。
- `beat*`：严格小于本人的人数 / 今年该项 ≥1 的人数。

## 关键词

`kw_tokens.py works|posts` 清洗正文并分词（繁体先逐字转简体，字表 `t2s.txt` 取自 OpenCC；先用互信息加左右熵找出站内新词再交给 jieba），`keywords.py` 算出：
- 全站作品 `kw.works`：在站原创里写到某词的篇数；各类别的词是该类别比其他类别更常用的词，至少 5 位作者用过。
- 全站评论 `kw.posts`：提到某词的人数。`wall` 要求 ≥40 人，且占发帖者的比例至少是 2021–2025 各年平均的 2 倍；`months` 要求当月 ≥14 人。
- 个人评论：≥3 帖提到（不足 30 帖的人 ≥2 帖），比例至少是全站的 3 倍；个人作品：词频 × 逆文档频率，有原创就只看原创。凑不满 5 个词的不展示。
- 只用未删除的作品和帖子。

词表可以直接改：`kw_stop.txt` 通用词，`kw_block.txt` 不雅与敏感词，`kw_keep.txt` 要保留的动词，`kw_format.txt` 档案格式用词，`kw_site_skip.txt` 只在全站页排除的词，`kw_ascii.txt` 评论里允许的英文词。评论里的英文词多是人名缩写，默认不展示；词典外的新词如果是某个用户名的一部分，也不展示。

## 库内数据问题（2026-12-22 已修库，备份与回滚脚本在 `~/db-backups/repair-20261222-april-syncer/`；统计脚本保留了防护）

2026-04-02 至 04-06 由 syncer-v2 写入的数据（已对照 syncer 库里的 Wikidot 原始时间戳）：
- 编辑和发布时间晚 8 小时：`MainDbBridge.ts` 把 JS Date 直接写进不带时区的列。1,086 行编辑、120 个页面已按原始时间改回。
- 投票：syncer 记的是"发现日期（北京日）"，主抓取记的是 UTC 日。581 票在 4 月 4 日多算一次，已修（173 行删除，408 行改回正确日期）；约 710 票只有这一份，无法核对，库里未动（每日曲线按比例估算，见 `APR4_MOVE`）。
- 投票的"天"是 UTC 日，即北京时间 8 点到次日 8 点。

2026-02-28 与 07-14 爬虫断档，当天的票记到了次日：每日曲线把两天合计平摊，"最安静的一天"不考虑这几天。

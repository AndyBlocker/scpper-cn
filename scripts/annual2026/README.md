# 2026 年度总结数据

```bash
A26_PYTHON=<venv>/bin/python bash scripts/annual2026/generate.sh 2026-12-25 <工作目录>
rsync -a --delete <工作目录>/out/annual2026/ bff/data/annual-summary/2026/   # 发布：BFF 直接读这个目录，不用重启
```

- 数据库只读（`q.sh` 强制 `default_transaction_read_only=on`）。全程约 4–5 分钟。
- 截止日含当天；2025 年对比自动取同一月日。要等截止日过完、爬虫追平后再跑。
- `analysis/common.py` 顶部写了去重和时区口径。
- 改了页面文字或数据后，用 `make_display_font.py` 重做标题字体子集，否则新字会退回系统字体。
- 人工维护的部分：`gen_annual2026.py` 里的爬虫断档日、竞赛显示名、新词名单。

个人数据里与别人有关的字段只用 +1：
- `favAuthors`：今年 +1 最多的作者（≥3 篇）；`author.fans`：给 TA 今年的作品 +1 最多的人（≥3 篇）。
- `twin`：+1 作品集合的 idf 加权余弦相似度最高的人；双方各 ≥20 篇、重合 ≥10 篇、+1 数量相差不超过 3 倍。
- `beat*`：严格小于本人的人数 / 今年该项 ≥1 的人数。

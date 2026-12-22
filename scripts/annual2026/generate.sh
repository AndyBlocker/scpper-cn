#!/bin/bash
# 生成 2026 年度总结数据：只读导出 → 六个分析脚本 → site.json / users/*.json
# 用法：generate.sh <统计截止日 yyyy-mm-dd，含当天> <工作目录>
# 需要 A26_PYTHON 指向装了 numpy / pandas / scipy / jieba 0.42.1 的 python。结果在 <工作目录>/out/annual2026/，不会自动发布。
set -euo pipefail
S=$(cd "$(dirname "$0")" && pwd); AS_OF=$1; W=$(mkdir -p "$2" && cd "$2" && pwd)
"$S/export.sh" "$AS_OF" "$W/ds"
"$S/run_analysis.sh" "$AS_OF" "$W/ds" "$W/out"
A26_AS_OF=$AS_OF A26_DS="$W/ds" A26_OUT="$W/out" "${A26_PYTHON:-python3}" "$S/analysis/gen_annual2026.py"
echo "GENERATED $W/out/annual2026"

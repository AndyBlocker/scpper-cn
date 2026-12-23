#!/bin/bash
# 用法：run_analysis.sh <AS_OF> <DS 目录> <OUT 目录>；六个脚本各写各的 metrics.json，再合并；关键词先逐篇找名字，再分词（作品、评论、投过票的旧作各一个进程）再汇总
set -euo pipefail
S=$(cd "$(dirname "$0")" && pwd); export A26_AS_OF=$1 A26_DS=$2; OUT=$3; mkdir -p "$OUT/logs"
pids=()
trap 'kill $(jobs -rp) 2>/dev/null || true' EXIT   # 中途失败时把后台的一起停掉，免得重跑时互相覆盖
for m in site site2 verify checks user buzz; do
  mkdir -p "$OUT/part/$m"; rm -f "$OUT/part/$m/metrics.json"
  A26_OUT="$OUT/part/$m" OMP_NUM_THREADS=4 "${A26_PYTHON:-python3}" "$S/analysis/$m.py" > "$OUT/logs/$m.log" 2>&1 & pids+=($!)
done
mkdir -p "$OUT/kw"
A26_OUT="$OUT/kw" "${A26_PYTHON:-python3}" "$S/analysis/kw_names.py" > "$OUT/logs/kw_names.log" 2>&1
for k in works posts read; do
  A26_OUT="$OUT/kw" OMP_NUM_THREADS=4 "${A26_PYTHON:-python3}" "$S/analysis/kw_tokens.py" $k > "$OUT/logs/kw_$k.log" 2>&1 & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
A26_OUT="$OUT/kw" OMP_NUM_THREADS=4 "${A26_PYTHON:-python3}" "$S/analysis/keywords.py" > "$OUT/logs/keywords.log" 2>&1
"${A26_PYTHON:-python3}" -I - "$OUT" <<'PY'
import json,sys,glob
o={}
for f in sorted(glob.glob(sys.argv[1]+'/part/*/metrics.json')): o.update(json.load(open(f)))
json.dump(o,open(sys.argv[1]+'/metrics.json','w'),ensure_ascii=False,indent=1); print('sections',sorted(o))
PY

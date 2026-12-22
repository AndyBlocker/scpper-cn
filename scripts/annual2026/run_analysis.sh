#!/bin/bash
# 用法：run_analysis.sh <AS_OF> <DS 目录> <OUT 目录>；六个脚本各写各的 metrics.json，再合并
set -euo pipefail
S=$(cd "$(dirname "$0")" && pwd); export A26_AS_OF=$1 A26_DS=$2; OUT=$3; mkdir -p "$OUT/logs"
pids=()
for m in site site2 verify checks user buzz; do
  mkdir -p "$OUT/part/$m"; rm -f "$OUT/part/$m/metrics.json"
  A26_OUT="$OUT/part/$m" OMP_NUM_THREADS=4 "${A26_PYTHON:-python3}" "$S/analysis/$m.py" > "$OUT/logs/$m.log" 2>&1 & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
"${A26_PYTHON:-python3}" -I - "$OUT" <<'PY'
import json,sys,glob
o={}
for f in sorted(glob.glob(sys.argv[1]+'/part/*/metrics.json')): o.update(json.load(open(f)))
json.dump(o,open(sys.argv[1]+'/metrics.json','w'),ensure_ascii=False,indent=1); print('sections',sorted(o))
PY
cp "$A26_DS/votes_daily.csv" "$OUT/votes_daily.csv"

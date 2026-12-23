#!/bin/bash
# 只读 psql；连接信息从 .env 读出后走环境变量，密码不会出现在进程列表里
set -euo pipefail
URL=$(grep -E "^DATABASE_URL" "${SCPPER_BACKEND_ENV:-/home/andyblocker/scpper-cn/backend/.env}" | head -1 | sed -E 's/^DATABASE_URL="?([^"]*)"?/\1/')
eval "$(A26_URL=$URL python3 -I -c '
import os, shlex
from urllib.parse import unquote, urlsplit
u = urlsplit(os.environ["A26_URL"])
for k, v in dict(PGHOST=u.hostname, PGPORT=u.port or 5432, PGUSER=unquote(u.username or ""), PGPASSWORD=unquote(u.password or ""), PGDATABASE=u.path.lstrip("/")).items():
    print("export %s=%s" % (k, shlex.quote(str(v))))
')"
unset URL
PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=600000' exec psql -X -P pager=off "$@"

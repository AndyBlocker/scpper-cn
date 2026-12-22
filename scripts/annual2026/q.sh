#!/bin/bash
# read-only psql helper
URL=$(grep -E "^DATABASE_URL" "${SCPPER_BACKEND_ENV:-/home/andyblocker/scpper-cn/backend/.env}" | sed -E 's/^DATABASE_URL="?([^"]*)"?/\1/')
PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=600000' psql "$URL" -X -P pager=off "$@"

#!/usr/bin/env bash
# 每日 SQLite 安全热备份脚本（使用 Python sqlite3.backup API，不锁表、保留近 14 天）
set -euo pipefail

DB_PATH="/srv/math-rocket-data/math_rocket.db"
BACKUP_DIR="/srv/math-rocket-data/backups"
mkdir -p "$BACKUP_DIR"

if [ ! -f "$DB_PATH" ]; then
  exit 0
fi

STAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/math_rocket_${STAMP}.db"

python3 - "$DB_PATH" "$OUT_FILE" <<'PY'
import sqlite3, sys
src_path, dst_path = sys.argv[1], sys.argv[2]
src = sqlite3.connect(src_path)
dst = sqlite3.connect(dst_path)
with dst:
    src.backup(dst)
dst.close()
src.close()
PY

# 仅保留最近 14 份备份
find "$BACKUP_DIR" -name 'math_rocket_*.db' -type f -mtime +14 -delete

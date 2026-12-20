#!/usr/bin/env bash
# Restore a backup made by backup.sh (folder) or by the db-backup service (auto-*.dump file).
#   ./scripts/restore.sh backups/manual-20270101-120000
#   ./scripts/restore.sh backups/auto-20270101-120000.dump
# WARNING: replaces ALL current data in the database (and attachments, if included).
set -euo pipefail
export MSYS_NO_PATHCONV=1  # Git Bash on Windows: keep container paths as-is
cd "$(dirname "$0")/.."

src="${1:-}"
if [ -z "$src" ] || [ ! -e "$src" ]; then
  echo "Usage: $0 <backup folder | .dump file>" >&2
  exit 1
fi
if [ -d "$src" ]; then dump="$src/db.dump"; uploads="$src/uploads.tar.gz"; else dump="$src"; uploads=""; fi
[ -f "$dump" ] || { echo "No database dump found at $dump" >&2; exit 1; }

if [ "${FORCE:-}" != "1" ]; then
  read -r -p "This REPLACES all current data with $src. Type 'restore' to continue: " answer
  [ "$answer" = "restore" ] || { echo "Aborted."; exit 1; }
fi

echo "→ Stopping app"
docker compose stop app

echo "→ Restoring database from $dump"
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction' < "$dump"

if [ -n "$uploads" ] && [ -f "$uploads" ]; then
  echo "→ Restoring attachments"
  docker compose run --rm --no-deps -T --entrypoint sh app \
    -c 'find /app/data/uploads -mindepth 1 -delete && tar -xzf - -C /app/data/uploads' < "$uploads"
fi

echo "→ Starting app"
docker compose start app
echo "✓ Restore complete"

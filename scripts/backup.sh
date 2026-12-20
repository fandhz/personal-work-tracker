#!/usr/bin/env bash
# Manual backup: PostgreSQL dump + attachments volume → ./backups/<timestamp>/
#   ./scripts/backup.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1  # Git Bash on Windows: keep container paths as-is
cd "$(dirname "$0")/.."

ts="$(date +%Y%m%d-%H%M%S)"
out="backups/manual-$ts"
mkdir -p "$out"

echo "→ Dumping database to $out/db.dump"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$out/db.dump"

echo "→ Archiving attachments to $out/uploads.tar.gz"
docker compose exec -T app tar -czf - -C /app/data/uploads . > "$out/uploads.tar.gz"

[ -s "$out/db.dump" ] || { echo "Database dump is empty!" >&2; exit 1; }
echo "✓ Backup complete: $out ($(du -sh "$out" | cut -f1))"

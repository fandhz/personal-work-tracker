#!/bin/sh
# Container entrypoint: wait for the DB, apply migrations, run the idempotent seed, start the server.
set -e

if [ -z "$DATABASE_URL" ]; then
  echo "[entrypoint] DATABASE_URL is not set" >&2
  exit 1
fi
if [ -z "$AUTH_SECRET" ] || [ "${#AUTH_SECRET}" -lt 32 ]; then
  echo "[entrypoint] AUTH_SECRET must be set and at least 32 characters long" >&2
  exit 1
fi

PRISMA="node /opt/prisma-cli/node_modules/prisma/build/index.js"

echo "[entrypoint] Applying database migrations..."
attempt=1
until $PRISMA migrate deploy --schema /app/prisma/schema.prisma; do
  if [ "$attempt" -ge 15 ]; then
    echo "[entrypoint] Database still unavailable after $attempt attempts, giving up" >&2
    exit 1
  fi
  echo "[entrypoint] Migration attempt $attempt failed, retrying in 4s..."
  attempt=$((attempt + 1))
  sleep 4
done

echo "[entrypoint] Running bootstrap seed..."
node /app/dist/seed.js

mkdir -p "${UPLOAD_DIR:-/app/data/uploads}"

echo "[entrypoint] Starting server on port ${PORT:-3000}"
exec "$@"

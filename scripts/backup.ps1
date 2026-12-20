# Manual backup on Windows: PostgreSQL dump + attachments volume -> .\backups\manual-<timestamp>\
#   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

$ts = Get-Date -Format "yyyyMMdd-HHmmss"
$out = "backups\manual-$ts"
New-Item -ItemType Directory -Force $out | Out-Null

# Write inside the containers, then docker cp out (avoids PowerShell pipeline re-encoding binary data).
Write-Host "-> Dumping database"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/db.dump'
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
docker compose cp db:/tmp/db.dump "$out\db.dump"
docker compose exec -T db rm -f /tmp/db.dump

Write-Host "-> Archiving attachments"
docker compose exec -T app tar -czf /tmp/uploads.tar.gz -C /app/data/uploads .
if ($LASTEXITCODE -ne 0) { throw "tar failed" }
docker compose cp app:/tmp/uploads.tar.gz "$out\uploads.tar.gz"
docker compose exec -T app rm -f /tmp/uploads.tar.gz

if ((Get-Item "$out\db.dump").Length -eq 0) { throw "Database dump is empty" }
Write-Host "OK Backup complete: $out"

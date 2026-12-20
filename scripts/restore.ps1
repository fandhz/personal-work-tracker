# Restore a backup on Windows (folder from backup.ps1/backup.sh, or an auto-*.dump file).
#   powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 backups\manual-20270101-120000 [-Force]
# WARNING: replaces ALL current data in the database (and attachments, if included).
param(
  [Parameter(Mandatory = $true)][string]$Source,
  [switch]$Force
)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

if (-not (Test-Path $Source)) { throw "Not found: $Source" }
if ((Get-Item $Source).PSIsContainer) {
  $dump = Join-Path $Source "db.dump"; $uploads = Join-Path $Source "uploads.tar.gz"
} else {
  $dump = $Source; $uploads = $null
}
if (-not (Test-Path $dump)) { throw "No database dump at $dump" }

if (-not $Force) {
  $answer = Read-Host "This REPLACES all current data with $Source. Type 'restore' to continue"
  if ($answer -ne "restore") { Write-Host "Aborted."; exit 1 }
}

Write-Host "-> Stopping app"
docker compose stop app

Write-Host "-> Restoring database"
docker compose cp "$dump" db:/tmp/restore.dump
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction /tmp/restore.dump'
if ($LASTEXITCODE -ne 0) { docker compose start app; throw "pg_restore failed" }
docker compose exec -T db rm -f /tmp/restore.dump

Write-Host "-> Starting app"
docker compose start app

if ($uploads -and (Test-Path $uploads)) {
  Write-Host "-> Restoring attachments"
  docker compose cp "$uploads" app:/tmp/uploads.tar.gz
  docker compose exec -T app sh -c 'find /app/data/uploads -mindepth 1 -delete && tar -xzf /tmp/uploads.tar.gz -C /app/data/uploads'
  $rc = $LASTEXITCODE
  # docker cp creates the file as root; remove it as root.
  docker compose exec -T -u root app rm -f /tmp/uploads.tar.gz
  if ($rc -ne 0) { throw "Attachment restore failed" }
}
Write-Host "OK Restore complete"

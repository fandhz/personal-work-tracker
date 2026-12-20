# Personal Work Timeline Tracker 2027

A self-hosted, single-user work management app: a full-year **Gantt master timeline**, projects, tasks and subtasks, milestones, calendar, workload analysis, reports and notes. It runs on Next.js 15, PostgreSQL 16 and Prisma, and deploys with Docker Compose.

## Features

| Area | What you get |
|---|---|
| **Dashboard** | Summary cards (projects, tasks, completed, in progress, pending, overdue, upcoming deadlines, completion rate), progress / monthly / quarterly / status / workload charts, Today's Focus, Upcoming Deadlines, Recently Updated, Priority Tasks |
| **Master Timeline** | 1 Jan – 31 Dec Gantt with Year / Quarter / Month / Week / Day views, zoom (buttons + Ctrl+wheel), Today marker, weekend shading, project → task → subtask bars with progress, milestone diamonds, deadline flags, dependency arrows, drag to move, drag edges to resize, filters (category, status, priority, search, completed), hide/show projects, year switcher |
| **Projects** | Code, category, dates, priority, status, auto or manual progress, budget, outcome, notes, colour; duplicate, archive, shift dates; detail page with overview, task tree, timeline, milestones, notes and attachments |
| **Tasks** | Subtasks, checklist, tags, estimated/actual hours, dependencies (cycle-checked), comments, recurrence (daily/weekly/monthly/yearly), reminders, attachments; progress rolls up subtask → task → project |
| **Milestones** | Grouped list with status tracking and completion dates |
| **Calendar** | Year / month / week / day views, recurring occurrences, quick-add on a day |
| **Workload** | Weekly hours vs. capacity, active-task load, overload warnings |
| **Reports** | Project, task, monthly, quarterly and year-end reports; export to **PDF**, **XLSX** and **CSV** |
| **Notes** | Rich-text notes (meeting, idea, decision, follow-up …) linked to projects/tasks, pinning |
| **Settings** | Profile & preferences (timezone, timeline year, week start, capacity), appearance, project categories, task tags, sample data, JSON export/import, password |
| **Other** | Global search / command palette (**Ctrl+K**), dark mode, responsive layout, automatic daily DB backups |

## Quick start (Docker)

Requires Docker with Compose v2.

```bash
cp .env.example .env
# edit .env: set POSTGRES_PASSWORD, AUTH_SECRET (openssl rand -base64 48),
#            ADMIN_EMAIL (a real inbox), ADMIN_PASSWORD (12+ chars) and SMTP_*
docker compose up -d --build
```

Open **http://localhost:3000** and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, then enter the 6-digit
code emailed to `ADMIN_EMAIL`. For a local HTTP test without real email, set `SECURE_COOKIES=false`,
`SMTP_HOST=mailpit SMTP_PORT=1025 SMTP_ALLOW_INSECURE=true SMTP_FROM=tracker@localhost` in `.env` and run
`docker compose -f docker-compose.yml -f docker-compose.mailpit.yml up -d --build`: the codes appear at
http://127.0.0.1:8025.

On first start the container applies database migrations, creates your account and (if `SEED_SAMPLE_DATA=true`) loads a few **SAMPLE** projects. You can remove them in *Settings → Sample data*.

| Service | Purpose |
|---|---|
| `app` | Next.js server on port `APP_PORT` (default 3000), runs as a non-root user |
| `db` | PostgreSQL 16, **not** exposed outside the Docker network |
| `db-backup` | `pg_dump` every `BACKUP_INTERVAL_HOURS` into `./backups`, keeps `BACKUP_RETENTION_DAYS` |

Data lives in the named volumes `pgdata` (database) and `uploads` (attachments). They survive `docker compose down` and rebuilds; only `docker compose down -v` deletes them.

## Backup & restore

```bash
./scripts/backup.sh                                  # → backups/manual-<timestamp>/ (db.dump + uploads.tar.gz)
./scripts/restore.sh backups/manual-<timestamp>      # full restore (asks for confirmation)
./scripts/restore.sh backups/auto-<timestamp>.dump   # restore DB from an automatic backup
```

On Windows use `scripts\backup.ps1` and `scripts\restore.ps1 <path> [-Force]`.
*Settings → Data export, import & backup* also offers a JSON export/import of all your records.

## Development

```bash
npm install
docker compose -f docker-compose.dev.yml up -d   # Postgres on 127.0.0.1:5433
cp .env.example .env                            # DATABASE_URL already points at :5433
npx prisma migrate dev
npm run db:seed
npm run dev                                     # http://localhost:3000
```

| Command | Purpose |
|---|---|
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build |
| `npm run test:smoke` | 51-check end-to-end API/page test (incl. the email-code sign-in via Mailpit) against a running instance (`BASE_URL`, `SMOKE_EMAIL`, `SMOKE_PASSWORD`; falls back to `.env`) |
| `npm run db:studio` | Browse the database |

## Configuration

All settings are documented in [`.env.example`](.env.example). The important ones:

| Variable | Notes |
|---|---|
| `AUTH_SECRET` | 32+ random characters; changing it signs everyone out |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Used only to create the account on first start. To reset a forgotten password set `ADMIN_RESET_PASSWORD=true`, restart, then set it back to `false` |
| `SECURE_COOKIES` | `true` (default): cookies only over HTTPS. `false` only for plain-HTTP local tests |
| `APP_BIND_ADDRESS` | `127.0.0.1` (default): reachable only by the reverse proxy on the same host |
| `LOGIN_EMAIL_CODE` | `true` (default): sign-in also needs a 6-digit code emailed to the account |
| `SMTP_HOST` … `SMTP_FROM` | Mail server for the sign-in codes; see docs/DEPLOYMENT.md |
| `TRUST_PROXY` | `true` behind Nginx (uses `X-Forwarded-For` for rate limits); `false` if exposed directly |
| `MAX_UPLOAD_MB` | Attachment size limit |

## Production deployment

Behind Cloudflare (orange-cloud proxy): follow [docs/DEPLOY-VPS-CLOUDFLARE.md](docs/DEPLOY-VPS-CLOUDFLARE.md) (Bahasa Indonesia, step by step) with `deploy/nginx/work-tracker-cloudflare.conf`.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for a VPS walkthrough with Nginx and Let's Encrypt HTTPS.

## Project layout

```
app/(app)/        pages (dashboard, timeline, projects, tasks, …)
app/api/          REST route handlers (all authenticated except /api/health and login)
components/       UI (gantt/, calendar/, charts/, tasks/, …)
lib/              domain logic: queries, progress roll-up, recurrence, analytics, exports
prisma/           schema, migrations, idempotent seed
scripts/          docker entrypoint, backup/restore, smoke test
deploy/nginx/     reverse proxy config
```

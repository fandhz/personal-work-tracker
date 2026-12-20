# Personal Work Timeline Tracker 2027

Single-user work tracker: Next.js 15 (App Router) + React 19 + Prisma 6 + PostgreSQL 16, deployed with Docker Compose. See README.md and docs/DEPLOYMENT.md.

## Commands

| Purpose | Command |
|---|---|
| Typecheck (run after every change) | `npm run typecheck` |
| Production build | `npm run build` |
| Dev server | `docker compose -f docker-compose.dev.yml up -d` then `npm run dev` (DB on 127.0.0.1:5433) |
| Migrations | `npx prisma migrate dev --name <change>` (dev) · applied automatically on container start |
| Full stack | `docker compose up -d --build` → http://localhost:3000 |
| End-to-end test | `npm run test:smoke` (51 checks against a running instance; reads `.env`; reads the email code from Mailpit, so start with `-f docker-compose.mailpit.yml`) |

There is no unit-test runner or ESLint config yet. Verify a change with typecheck, then rebuild the Docker image and run `npm run test:smoke`.

## Codebase map

- Before searching the code broadly, check the graphify graph in `graphify-out/`: `GRAPH_REPORT.md`, `graphify query "<question>"`, `graphify callers <name>`. After larger changes, rebuild it with `/graphify . --update`.
- `lib/` holds the domain logic: `queries.ts` (DTOs), `progress.ts` (subtask → task → project roll-up), `recurrence.ts`, `analytics.ts`, `report-export.ts`, `validation.ts` (zod).
- `app/api/**` route handlers are wrapped in `withAuth` (`lib/api.ts`). They validate with zod and scope every query to the owner.
- `components/gantt/gantt.tsx` is the Master Timeline, the top-priority feature. It is the largest module and weakly cohesive, so refactor it with care.

## Conventions

- Dates are calendar days stored as UTC midnight (`YYYY-MM-DD` in DTOs). Use the helpers in `lib/dates.ts`, never raw `new Date(str)`.
- Any change to tasks or subtasks must call `recalcTaskTree` / `recalcProject` (`lib/progress.ts`) inside the same transaction.
- Docker: the Next standalone tracer misses packages resolved via the `module-sync` export condition. If a new dependency fails only in the container with `MODULE_NOT_FOUND`, copy it explicitly in the `Dockerfile` (see `generator-function`).
- Never commit `.env` or `backups/`.
- Auth: password → emailed code (`lib/login-code.ts`, routes `app/api/auth/{login,verify,resend}`) → session JWT with `typ:"session"` and `sv` = `User.sessionVersion`. Bump `sessionVersion` to revoke sessions. New public routes must be added to `PUBLIC_PATHS` in `middleware.ts`.
- Rate limits live in `lib/rate-limit.ts` (in-memory, single instance). Client IP comes from `lib/client-ip.ts`.

## ECC

ECC rules for this stack are installed in `.claude/rules/ecc/` (`common`, `typescript`, `web`, `react`). Follow them. Useful reviewers and skills:

- after code changes: `ecc:typescript-reviewer`, `ecc:react-reviewer`, `ecc:security-reviewer` (auth, uploads, API input)
- schema or query work: `ecc:database-reviewer`, skills `prisma-patterns`, `postgres-patterns`
- build failures: `ecc:build-error-resolver`; Docker work: skills `docker-patterns`, `deployment-patterns`
- before finishing: `/ecc:quality-gate` or the `verification-loop` skill

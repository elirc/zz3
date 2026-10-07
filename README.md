# Support Hub

Support Hub is a production-style customer support ticketing and queue management application for a single company. It is built to teach backend-heavy product engineering patterns: explicit RBAC, validation boundaries, service-layer workflow logic, audit/history modeling, SLA tracking, escalations, reporting queries, and maintainable code organization.

## Stack

- Next.js 16 App Router + React 19 + TypeScript (`package.json:24-27`)
- PostgreSQL through Prisma 7 with the `@prisma/adapter-pg` driver adapter (`src/lib/db/prisma.ts:18-27`)
- The Prisma client is generated into `src/generated/prisma` (`prisma/schema.prisma:1-4`); that folder is committed, so regenerate it after schema changes
- Zod 4, React Query 5, Tailwind CSS 4
- REST route handlers under `src/app/api`
- Vitest 4 with v8 coverage (`package.json:10`, `vitest.config.ts:9-12`)

## Local setup

1. Create `.env` with `DATABASE_URL`. There is no `.env.example` in this clone; `prisma.config.ts:1` loads `.env` via `dotenv`, and `src/lib/db/prisma.ts:22-24` falls back to `postgresql://postgres:postgres@localhost:5432/support_hub?schema=public` when the variable is missing.
2. Start Postgres with `docker compose up -d postgres` (`docker-compose.yml`).
3. Run `npm install`.
4. Run `npx prisma migrate dev` (migrations path `prisma/migrations`, `prisma.config.ts:6-9`).
5. Run `npm run prisma:seed`. The seed **deletes every row** in every table before inserting (`prisma/seed.ts:13-31`), so never point it at data you care about.
6. Run `npm run dev` and open `/`.

Opening `/` without a cookie signs you in automatically as the first active user ordered by role (`src/app/page.tsx:9-13`, `src/services/session-service.ts:17-31`). The UI then lets you switch to any seeded user. Seeded users (`prisma/seed.ts:35-57`): a support manager, a support lead, two agents, a read-only observer, and one customer-portal user.

## Important directories

- `src/app` contains the App Router UI (`page.tsx`) and 11 REST route files under `src/app/api`.
- `src/services` owns workflow logic (`ticket-service.ts`), SLA rules (`sla-service.ts`, `sla-job-service.ts`), sessions and saved views.
- `src/repositories` owns database access and include/query shape decisions.
- `src/lib/permissions/policies.ts` and `src/lib/validation/*` centralize authorization and validation.
- `prisma/schema.prisma` defines 19 models and 9 enums.
- `docs/architecture` and `docs/learning` contain the code-anchored teaching docs.

## Before you treat this as secure

The session is a **plain, unsigned JSON cookie** holding the user's id, name, email and role (`src/lib/auth/session.ts:21-34`, `:46-53`). Anyone can edit it in devtools and become any role, and `PATCH /api/session` lets any signed-in user switch to any other user (`src/app/api/session/route.ts:38-43`). This is intentional demo scaffolding for exploring RBAC, and it is the first thing to replace before real use. `docs/architecture/auth-and-permissions.md` lists this and the other confirmed findings.

## Learning docs

Start with `docs/learning/README.md` for the onboarding guide, then `docs/architecture/request-lifecycle.md` for line-by-line request traces.
</content>

# Build Journal

## Stage 1 — Chose the architectural seams
- Built: the route/service/repository plan and the single-company scope decision.
- Decision: no multi-tenancy in v1 because the requirements describe one company’s internal support operation, but repositories and services stay explicit so `tenantId` can be added later.
- Why: this keeps the project focused on workflow, SLA, and auditability without adding a second axis of complexity too early.

## Stage 2 — Defined the domain schema
- Built: `prisma/schema.prisma`, `prisma.config.ts`, `.env.example`, and `docker-compose.yml`.
- Decision: keep explicit history tables (`TicketStatusHistory`, `AssignmentHistory`, `QueueTransferHistory`) instead of relying only on `AuditLog`.
- Why: support operations often need both reconstructable workflow history and free-form audit events.

## Stage 3 — Established auth, validation, and permissions
- Built: `src/lib/auth/session.ts`, `src/lib/validation/ticket-schemas.ts`, `src/lib/permissions/policies.ts`, and `src/lib/http/route-helpers.ts`.
- Decision: lightweight cookie session instead of external auth.
- Why: the project is teaching backend workflow design, so local session mechanics are enough to expose the important RBAC boundary.

## Stage 4 — Built the service and repository backbone
- Built: `src/repositories/*.ts`, `src/services/ticket-service.ts`, `src/services/sla-service.ts`, `src/services/ticket-workflow.ts`, and `src/services/sla-job-service.ts`.
- Decision: thin route handlers, service-layer orchestration, Prisma-backed repositories.
- Why: this keeps business rules centralized and makes the codebase reviewable for a junior-to-mid engineer.

## Stage 5 — Exposed REST APIs and support workspace UI
- Built: ticket, dashboard, session, bootstrap, and saved-view route handlers plus the React Query-driven internal console in `src/components/support-hub-client.tsx`.
- Decision: one internal workspace page instead of many nested screens.
- Why: it keeps the project focused on backend-heavy learning while still exercising the workflows end to end.

## Stage 6 — Added tests and learning docs
- Built: Vitest config, focused unit tests, and the docs under `docs/architecture` and `docs/learning`.
- Decision: choose tests that catch permission leaks, invalid transitions, boundary validation bugs, and SLA pause mistakes.
- Why: these are small in number but high in leverage for a workflow-heavy support system.

## Major decisions

### Decision: service layer plus repositories instead of direct Prisma in routes
- Why it matters: ticketing logic touches authz, SLA state, histories, audits, and escalations on nearly every write.
- Options:
  - Direct Prisma in route handlers: fast to start, but logic fragments quickly.
  - Service layer plus repositories: more files, but clear ownership of orchestration vs data access.
  - Event sourcing: excellent auditability, but too heavy for the learning goals here.
- Choice: service layer plus repositories.
- Why this option won: it teaches the strongest maintainable pattern without drowning the project in infrastructure.
- Junior vs mid vs senior lens:
  - Junior notices more files.
  - Mid notices the duplication this prevents.
  - Senior notices how much safer future rule changes become.

### Decision: PostgreSQL + Prisma instead of a demo-only in-memory store
- Why it matters: the project is meant to model realistic operational data, history, and reporting.
- Options:
  - In-memory data only: easier demo story, but weaker persistence realism.
  - SQLite: simpler local setup, but less aligned with the requested production-style stack.
  - PostgreSQL + Prisma: more realistic operational shape and query behavior.
- Choice: PostgreSQL + Prisma.
- Why this option won: it best matches the target learning value and keeps the schema design honest.
- Junior vs mid vs senior lens:
  - Junior notices setup overhead.
  - Mid notices stronger schema and migration habits.
  - Senior notices production parity and clearer future scaling paths.

### Decision: local cookie session instead of external auth provider
- Why it matters: auth must exist from day one, but auth infrastructure should not overshadow the workflow code.
- Options:
  - Full external provider: realistic, but distracts from the learning objective.
  - No auth: simpler, but invalidates the permissions and ownership design.
  - Lightweight cookie session: enough to demonstrate session trust, RBAC, and customer ownership.
- Choice: lightweight cookie session.
- Why this option won: it keeps the security boundary visible in code while staying small enough for a teaching repo.
- Junior vs mid vs senior lens:
  - Junior notices faster setup.
  - Mid notices the backend still owns identity.
  - Senior notices the auth seam can later be swapped without rewriting the service layer.

## PR Slices

### Slice 1 — Schema and infrastructure skeleton
- Purpose: establish the data model and runtime setup the rest of the app depends on.
- Novel logic files: `prisma/schema.prisma`, `prisma.config.ts`, `src/lib/db/prisma.ts`, `prisma/seed.ts`
- Reviewer focus:
  - `prisma/schema.prisma`: verify the required history, SLA, escalation, and saved-view models exist.
  - `src/lib/db/prisma.ts`: verify the Prisma singleton and adapter setup.
  - `prisma/seed.ts`: verify the sample data actually exercises the domain.
- Stronger reviewer flag: a schema that tracks current ticket state but not the history tables needed to explain how it got there.

### Slice 2 — Auth, permissions, validation, and HTTP boundary
- Purpose: create the explicit trust boundary before building workflow writes.
- Novel logic files: `src/lib/auth/session.ts`, `src/lib/permissions/policies.ts`, `src/lib/validation/ticket-schemas.ts`, `src/lib/http/route-helpers.ts`
- Reviewer focus:
  - `src/lib/auth/session.ts`: verify identity comes from the cookie, not request payloads.
  - `src/lib/permissions/policies.ts`: verify customer ownership and internal-role checks.
  - `src/lib/validation/ticket-schemas.ts`: verify clients cannot post workflow-owned fields directly.
- Stronger reviewer flag: a route that hides forbidden actions in the UI but never enforces them on the server.

### Slice 3 — Repositories and service-layer workflows
- Purpose: implement the operational core of the ticketing system.
- Novel logic files: `src/repositories/ticket-repository.ts`, `src/repositories/queue-repository.ts`, `src/services/ticket-service.ts`, `src/services/sla-service.ts`, `src/services/ticket-workflow.ts`
- Reviewer focus:
  - `src/services/ticket-service.ts`: verify all multi-step writes stay transactional.
  - `src/repositories/ticket-repository.ts`: verify the detail include graph covers the full timeline shape.
  - `src/services/sla-service.ts`: verify deadlines are evaluated, not recomputed from scratch.
- Stronger reviewer flag: mutating the ticket row without creating the matching history and audit rows.

### Slice 4 — REST API surface and background workflow
- Purpose: expose the service layer through thin routes and model periodic SLA evaluation.
- Novel logic files: `src/app/api/tickets/*`, `src/app/api/bootstrap/route.ts`, `src/services/sla-job-service.ts`, `src/services/dashboard-service.ts`
- Reviewer focus:
  - Ticket route files: verify they validate and delegate instead of owning business rules.
  - `src/services/sla-job-service.ts`: verify breach escalation only fires from persisted SLA state.
  - `src/services/dashboard-service.ts`: verify dashboard access is permission-checked.
- Stronger reviewer flag: route handlers reaching directly into Prisma and quietly bypassing service-layer rules.

### Slice 5 — Internal workspace UI, tests, and docs
- Purpose: make the workflows explorable through a single operational console and document how to read the codebase.
- Novel logic files: `src/components/support-hub-client.tsx`, `src/hooks/use-support-hub.ts`, `src/components/tickets/ticket-detail-panel.tsx`, `src/tests/unit/*.test.ts`, `docs/architecture/*`, `docs/learning/*`
- Reviewer focus:
  - `src/components/support-hub-client.tsx`: verify the UI is exercising API workflows rather than duplicating backend rules.
  - `src/hooks/use-support-hub.ts`: verify mutations and invalidation target the right query keys.
  - `docs/learning/flow-traces.md`: verify the traces match real functions and files.
- Stronger reviewer flag: docs that describe a generic architecture instead of the actual files that were built.

## Reconciling the journal with the code in this clone

The stages above record intent; this section records what a reviewer finds when checking them against the committed code. Line numbers refer to this clone.

- **Demo session.** The journal treats the cookie session as a teaching shortcut. In code it is an unsigned JSON cookie (`src/lib/auth/session.ts:29-30`, `:49`) plus an open user-switch endpoint (`src/app/api/session/route.ts:38-43`). Record explicitly that every role check in the app is only as strong as this cookie.
- **"Every mutating workflow uses a transaction."** True for `ticket-service.ts` (comment at `:904-905`), but the guard-and-load phase is outside each transaction, and `sla-job-service.ts` writes without one.
- **Reassignment restricted to leads and managers.** True for `POST /assign` (`ticket-service.ts:790`); not true for `PATCH /api/tickets/[ticketId]`, which accepts `assigneeId` and `queueId` from agents (`:403`, `:427-428`).
- **SLA pause behavior.** States become `PAUSED`, but deadlines are never extended and `accumulatedPauseMs` never grows (`src/services/sla-service.ts:77-83`).
- **Customer portal.** Ticket-level ownership is enforced (`src/lib/permissions/policies.ts:41-54`), but customer replies move tickets to `WAITING_ON_CUSTOMER` (`ticket-service.ts:571-572`), customers receive escalation details (`:216-223`), and `/api/bootstrap` returns the requester directory to them (`src/app/api/bootstrap/route.ts:21-34`).
- **UI slice.** `src/hooks/use-support-hub.ts` has no create-ticket helper, and saved views apply only `filters.search` (`src/components/support-hub-client.tsx:223-229`).

### Exercises

1. **Goal:** write the missing decision record. **Check:** add a decision block comparing signed-cookie sessions, server-side sessions and an auth provider, state the choice for production, and list the files that change.
2. **Goal:** grade the slices. **Check:** for each slice's reviewer focus, mark holds / partially holds / fails with a file and line.
3. **Goal:** plan the hardening slice. **Check:** draft a slice covering the session fix, the reassignment bypass, the reply-status inversion and pause accounting, with one "stronger reviewer flag" per item.

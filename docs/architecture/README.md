# Architecture Overview

Support Hub is organized around a thin-route, service-layer, repository-backed backend. The main request path is:

1. App Router route handlers in `src/app/api/.../route.ts` (11 files).
2. Shared request helpers in `src/lib/http/route-helpers.ts`: `requireRouteSession()` (`:68`), `parseJson()` (`:17-20`), and `withRouteErrorHandling()` (`:24-66`).
3. Validation schemas in `src/lib/validation/ticket-schemas.ts` and `saved-view-schemas.ts`.
4. Service-layer orchestration in `src/services/*.ts`.
5. Repositories in `src/repositories/*.ts`, built as factories over a `DbClient` (`src/repositories/index.ts:3`), so the same repository code runs against `prisma` or a transaction client.
6. The schema in `prisma/schema.prisma`, with the generated client in `src/generated/prisma`.

Line numbers refer to this clone.

## Top-level folder relationships

- `src/app`: one page (`page.tsx`, which ensures a session exists, `:9-13`) and the REST routes. Example: `src/app/api/tickets/[ticketId]/status/route.ts:9-15` requires a session, parses `statusTransitionSchema`, and calls `changeTicketStatus()`.
- `src/components`: the single-page workspace. `src/components/support-hub-client.tsx` drives everything through `src/hooks/use-support-hub.ts`.
- `src/hooks/use-support-hub.ts`: fetch helpers for `/api/bootstrap` (`:22-36`), ticket detail (`:38-43`), session (`:45-49`, `:70-75`) and the ticket mutations (`:77-123`). There is no client helper for `POST /api/tickets`, so the UI cannot create tickets; use a REST client.
- `src/lib/auth/session.ts`: the demo session cookie (see `auth-and-permissions.md`).
- `src/lib/http`: `AppError` and helpers (`errors.ts:1-26`) plus `route-helpers.ts`.
- `src/lib/permissions/policies.ts`: role predicates and `assert*` guards (`:15-90`).
- `src/repositories`: `ticket-repository.ts` owns the detail include graph (`:15-73`) and list query builder (`:80-173`); `queue-repository.ts` resolves SLA policies (`:79-93`); `dashboard-repository.ts` aggregates in memory (`:17-120`).
- `src/services`: `ticket-service.ts` (905 lines) owns every ticket workflow; `sla-service.ts` computes SLA states; `sla-job-service.ts` is a batch job with no caller in the app.
- `prisma/seed.ts`: wipes all tables (`:13-31`) and inserts demo users, queues, policies, requesters and tickets.

## Response contract

`withRouteErrorHandling()` returns the work result as the whole body with **status 200 in every success case** (`route-helpers.ts:22`, `:26`), including ticket creation. Errors are `{ error: { code, message, details } }`: `VALIDATION_ERROR` 400 for Zod (`:28-39`), the `AppError` status otherwise (`:41-52`), and a logged 500 for anything else (`:54-64`). Malformed JSON makes `request.json()` throw a `SyntaxError`, which falls into the 500 branch.

## Route inventory

| Route | Method | Service | Guard inside the service |
|---|---|---|---|
| `/api/session` | GET | `switchSessionUser` fallback | none; creates a session if missing |
| `/api/session` | PATCH | `switchSessionUser` | any session may switch to any active user |
| `/api/bootstrap` | GET | `getBootstrapData` + repositories | dashboard skipped for customers only |
| `/api/dashboards/overview` | GET | `getOverviewDashboard` | `assertCanViewDashboards` |
| `/api/saved-views` | GET / POST | `listSavedViews` / `createSavedView` | sharing limited to leads/managers |
| `/api/tickets` | GET / POST | `listTickets` / `createTicket` | customer scoping / `canModifyTickets` |
| `/api/tickets/[ticketId]` | GET / PATCH | `getTicketDetail` / `updateTicketMetadata` | `assertCanViewTicket` / `canModifyTickets` |
| `/api/tickets/[ticketId]/replies` | POST | `addPublicReply` | `assertCanReplyPublicly` + `assertCanViewTicket` |
| `/api/tickets/[ticketId]/notes` | POST | `addInternalNote` | `assertCanAddInternalNote` |
| `/api/tickets/[ticketId]/status` | POST | `changeTicketStatus` | `assertCanChangeStatus` + transition table |
| `/api/tickets/[ticketId]/assign` | POST | `reassignTicket` | `assertCanReassignTicket` (leads, managers) |
| `/api/tickets/[ticketId]/escalate` | POST | `escalateTicket` | `assertCanEscalateTicket` |

## Senior-review findings (architecture level)

Confirmed by reading this clone; none reproduced against a running server.

- **A1. Forgeable identity.** The session cookie is unsigned JSON parsed with `JSON.parse` and trusted as-is (`src/lib/auth/session.ts:29-30`). Editing it changes role and email. Customer scoping compares that email with the requester's (`src/lib/permissions/policies.ts:46-48`), so a forged email reads any customer's tickets.
- **A2. Agents can reassign through the back door.** `reassignTicket` requires lead or manager (`src/services/ticket-service.ts:790`; `policies.ts:38-39`), but `PATCH /api/tickets/[ticketId]` accepts `assigneeId` and `queueId` (`src/lib/validation/ticket-schemas.ts:66-67`) and only requires `canModifyTickets`, which includes agents (`ticket-service.ts:403`, `:427-428`).
- **A3. Customer replies pause the SLA.** When a customer replies, `addPublicReply` moves the ticket to `WAITING_ON_CUSTOMER` (`ticket-service.ts:571-572`), the status that means support is waiting on the customer, and that status pauses the SLA by default (`src/services/ticket-workflow.ts:40-42`, `prisma/schema.prisma:264`). The move also bypasses `assertValidStatusTransition` (for example `RESOLVED → WAITING_ON_CUSTOMER` is not in the table, `ticket-workflow.ts:19`).
- **A4. Customers receive internal escalation data.** `mapTicketDetail` always includes `escalations` with reasons and owner names, and SLA state (`ticket-service.ts:210-223`), regardless of role; only the timeline and attachments are filtered.
- **A5. Bootstrap over-shares.** `/api/bootstrap` returns every requester (name, email, company, VIP flag), every assignable user and all queue summaries to any session, including customers (`src/app/api/bootstrap/route.ts:21-34`).
- **A6. SLA pause is not accounted.** `accumulatedPauseMs` is copied through and never increased, and due dates are never extended after a pause (`src/services/sla-service.ts:77-83`). A ticket paused for a week is judged against its original deadlines when it resumes.

## Exercises

1. **Goal:** forge a session. **Check:** in devtools, replace the `support-hub-session` cookie with `{"id":"x","name":"x","email":"x","role":"SUPPORT_MANAGER"}` (URL-encoded) and call `GET /api/dashboards/overview`. Expect 200. Then sign the cookie (for example an HMAC with a server secret) and verify the forged value now yields 401.
2. **Goal:** reproduce A2. **Check:** as an agent (`avery.shah@supporthub.test`), `PATCH /api/tickets/<id>` with `{"assigneeId":"<another agent id>"}`. Expect 200 and a new `AssignmentHistory` row, while `POST /api/tickets/<id>/assign` with the same body returns 403.
3. **Goal:** confirm the 200-on-create contract. **Check:** `POST /api/tickets` as a lead and note the status code (200, not 201). Decide whether `withRouteErrorHandling` should accept a status argument.
</content>

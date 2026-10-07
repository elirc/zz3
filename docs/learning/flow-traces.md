# Flow Traces

Each flow lists files in execution order with the lines that run, then what to notice and what could go wrong.

## Flow: First visit and session bootstrap

1. `src/app/page.tsx:8-13`: server component; `readSession()` returns null for a new browser, so it calls `getOrCreateSessionPayload()`.
2. `src/services/session-service.ts:17-32`: loads active users (`src/repositories/user-repository.ts:20-25`) and writes the first one into the cookie (`src/lib/auth/session.ts:46-53`).
3. `src/components/support-hub-client.tsx`: client mounts and calls `useSessionPayload()` (`src/hooks/use-support-hub.ts:45-49`) and `useBootstrapData()` (`:32-36`).
4. `src/app/api/bootstrap/route.ts:9-36`: tickets, queue summaries and dashboard via `getBootstrapData` (`src/services/ticket-service.ts:889-902`), plus assignable users, requesters, queues and saved views.

What could go wrong: the bootstrap payload is the same shape for every role except the dashboard; a customer receives the full requester directory.

## Flow: Internal ticket creation (API only)

1. No UI path: `use-support-hub.ts` has no create helper. Use `curl -X POST /api/tickets` with the session cookie.
2. `src/app/api/tickets/route.ts:20-25`: session, `createTicketSchema`.
3. `src/lib/validation/ticket-schemas.ts:42-56`.
4. `src/services/ticket-service.ts:282-291`: permission (409 on failure), SLA policy lookup.
5. `src/services/sla-service.ts:30-65`: initial due dates and states.
6. `ticket-service.ts:296-379`: one transaction for the ticket, tags, SLA tracking, histories, audit and optional urgent escalation.
7. `src/repositories/ticket-repository.ts:175-179`: reload with the full include graph.
8. Returns 200 with `TicketDetail`.

## Flow: Customer portal ownership rejection

1. `src/hooks/use-support-hub.ts:38-43`: `GET /api/tickets/[ticketId]`.
2. `src/app/api/tickets/[ticketId]/route.ts:9-14`.
3. `src/lib/http/route-helpers.ts:68` → `src/lib/auth/session.ts:36-44`.
4. `src/services/ticket-service.ts:259-264`: `requireWorkflowTicket` (404 if missing), `mapTicketDetail`, then `assertCanViewTicket`.
5. `src/lib/permissions/policies.ts:41-54`: customer email must equal the requester email (case-insensitive).
6. `src/lib/http/errors.ts:19-20`: `forbidden()`.
7. `route-helpers.ts:41-52`: 403.

What to notice: the full detail (including internal timeline data) is built *before* the check, then discarded; correct but wasteful, and a future refactor that returns early could leak it.
What could go wrong: the email comes from the unsigned cookie.

## Flow: Status transition with SLA update

1. `src/components/tickets/ticket-detail-panel.tsx`: the user picks a status.
2. `src/components/support-hub-client.tsx`: the status mutation fires.
3. `src/hooks/use-support-hub.ts:98-103`: `POST /api/tickets/[ticketId]/status`.
4. `src/app/api/tickets/[ticketId]/status/route.ts:9-15`.
5. `src/lib/validation/ticket-schemas.ts:90-93`.
6. `src/services/ticket-service.ts:694-700`: `assertCanChangeStatus`, `assertValidStatusTransition`, and a redundant closed-ticket check (the table already only allows `CLOSED → OPEN`).
7. `src/services/ticket-workflow.ts:24-32`: same-status requests pass silently.
8. `ticket-service.ts:703-776`: update timestamps and flags (`:706-712`), status history (`:714-720`), SLA re-evaluation and upsert (`:722-751`), audit (`:753-761`), and a `MANUAL` escalation when the target is `ESCALATED` (`:763-773`).
9. Returns 200.

What could go wrong: `ESCALATED → ESCALATED` passes the transition check (`ticket-workflow.ts:25-27`) and creates another escalation record and another status-history row each time.

## Flow: Lead reassigns and transfers a ticket

1. `src/components/tickets/ticket-detail-panel.tsx`: lead selects assignee and queue.
2. `src/hooks/use-support-hub.ts:105-113`: `POST /api/tickets/[ticketId]/assign`.
3. `src/app/api/tickets/[ticketId]/assign/route.ts:9-15`.
4. `src/services/ticket-service.ts:790-829`: guard, load, transaction with assignment history, optional queue-transfer history, audit.
5. Returns 200.

What could go wrong: the SLA policy is not re-resolved for the new queue (compare `updateTicketMetadata`, `ticket-service.ts:409-414`, `:460-473`).

## Flow: Background SLA breach evaluation

1. Nothing in the app calls `runSlaEvaluationJob()` (`src/services/sla-job-service.ts:15-83`); a scheduler would.
2. `src/repositories/ticket-repository.ts:233-247`: all open tickets with tracking and open escalations.
3. `src/services/sla-service.ts:67-100`: recompute states.
4. `ticket-repository.ts:212-229`: upsert tracking (one statement per ticket, no transaction).
5. On breach of a non-escalated ticket: `isEscalated = true` (`sla-job-service.ts:59-62`) and, only if assigned, an `SLA_BREACH` escalation raised "by" the assignee (`:65-75`).
6. Returns `{ evaluatedAt, processedCount }`.

What could go wrong: unassigned breached tickets get the flag but no escalation record and no audit row; the job loads every open ticket with its full escalation list in one query.

## Exercises

1. **Goal:** reproduce duplicate escalations. **Check:** as a lead, post `{"status":"ESCALATED","reason":"x"}` to the same ticket twice; the detail's `escalations` array grows by two, and the second call adds a `TicketStatusHistory` row whose `fromStatus` and `toStatus` are both `ESCALATED`.
2. **Goal:** wire the SLA job. **Check:** add a route `POST /api/jobs/sla` guarded by `assertCanViewDashboards` (or a secret) that calls `runSlaEvaluationJob()`; after setting a ticket's `firstResponseDueAt` in the past, one call flips `isEscalated` to `true`.
3. **Goal:** move the visibility check earlier. **Check:** rewrite `getTicketDetail` to check ownership on the raw `ticket.requester.email` before `mapTicketDetail`; a customer requesting another requester's ticket still receives 403, and `src/tests/unit/portal-visibility.test.ts` still passes because it tests the policy function directly.
</content>

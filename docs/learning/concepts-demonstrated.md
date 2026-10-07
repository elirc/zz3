# Concepts Demonstrated

Each concept: where to look (with lines), what the code does, the risk if it were wrong, and a gap visible in this clone.

## Service layer
Where to look: `src/services/ticket-service.ts` — `createTicket()` (`:266-386`), `changeTicketStatus()` (`:686-783`), `reassignTicket()` (`:785-836`). Smaller example: `src/services/dashboard-service.ts:6-9`.
What the code does: guard, load, then one `prisma.$transaction` for the row change, history rows, SLA upsert and audit row, then reload and map for the caller's role.
Risk if wrong: rules duplicate across routes, UI and jobs.
Gap: the guard-and-load phase runs before the transaction, so status checks race with concurrent writers; `updateTicketMetadata` and `reassignTicket` enforce different permissions for the same fields.

## Repository pattern
Where to look: `src/repositories/ticket-repository.ts` — `ticketDetailInclude` (`:15-73`), `listTickets()` (`:80-173`), `findWorkflowTicket()` (`:175-179`). Factories take a `DbClient` (`src/repositories/index.ts:3`).
What the code does: one authoritative include graph; repositories work inside or outside a transaction.
Risk if wrong: inconsistent shapes, N+1 queries, inconsistent authorization data.
Gap: the detail include loads full `User` rows for every author and actor (`:30`, `:37`, `:43`, `:70`), which the mapper later trims; the list endpoint ignores most of the filters `listTickets` supports.

## Zod validation boundary
Where to look: `src/lib/validation/ticket-schemas.ts:21-100`; `parseJson()` in `src/lib/http/route-helpers.ts:17-20`.
What the code does: separate create/update/reply/note/assign/status/escalate contracts; duplicate-tag refinements; the update schema deliberately excludes timestamps and escalation flags (`:102-103`).
Risk if wrong: clients set fields the workflow should own.
Gap: the update schema includes `assigneeId` and `queueId` (`:66-67`), which re-opens the assignment boundary the comment means to close.

## Auth/session flow
Where to look: `src/lib/auth/session.ts:21-53`; `src/services/session-service.ts:17-58`.
What the code does: a JSON cookie names the acting user; the first visit auto-selects a user; the UI can switch users.
Risk if wrong: identity becomes spoofable.
Gap: it is spoofable today (unsigned cookie, open `PATCH /api/session`), which is acceptable only as demo scaffolding.

## Role-based access control
Where to look: `src/lib/permissions/policies.ts:15-90`.
What the code does: small role predicates composed into `assert*` guards called at the top of each service function.
Risk if wrong: internal actions or customer data leak.
Gap: guards check *who* you are, but not *which* ticket: every internal role sees and edits every ticket; queue membership is modeled but unused.

## Status and state transitions
Where to look: `src/services/ticket-workflow.ts:14-32`; `changeTicketStatus()` (`ticket-service.ts:694-700`).
What the code does: a directional edge table; `CLOSED` can only reopen to `OPEN`.
Risk if wrong: finished work re-enters queues unexpectedly.
Gap: `addPublicReply` changes status without the table; same-status transitions are allowed and have side effects.

## Audit logging
Where to look: every mutation in `ticket-service.ts` calls `createAuditLog()` inside its transaction (for example `:341-353`, `:753-761`).
What the code does: an append-only trail with actor, action, summary and JSON metadata.
Risk if wrong: no traceability.
Gap: `runSlaEvaluationJob` changes escalation state without any audit row (`src/services/sla-job-service.ts:54-76`); the reassign and escalate audits store raw input as metadata (`ticket-service.ts:825`, `:876`).

## SLA tracking
Where to look: `src/services/sla-service.ts:30-100`; `src/lib/utils/dates.ts:9-30`.
What the code does: deadlines from policy minutes at creation; state recomputed on each touch.
Risk if wrong: false breaches or hidden breaches.
Gap: pauses never extend deadlines; queue changes switch the policy but keep old deadlines; reopening keeps the resolution SLA `MET`.

## Background job design
Where to look: `src/services/sla-job-service.ts:15-83`.
What the code does: a batch re-evaluation that flags breached tickets and opens escalations.
Risk if wrong: time-based state only updates when a human touches a ticket.
Gap: nothing schedules or exposes the job; writes are per-statement without a transaction.

## Data isolation by ownership
Where to look: `src/lib/permissions/policies.ts:41-54`; `listTickets` customer scope (`ticket-service.ts:248`, `src/repositories/ticket-repository.ts:103-109`).
What the code does: customers see only tickets whose requester email matches theirs.
Risk if wrong: one customer reads another's tickets.
Gap: the email is taken from the forgeable cookie, and the bootstrap endpoint returns the whole requester directory to customers.

## Exercises

1. **Goal:** connect gaps to requests. **Check:** for each "Gap", write one HTTP request that demonstrates it; at least eight should be distinct.
2. **Goal:** scope internal users by queue. **Check:** sketch the `where` you would add to `listTickets` for agents using `QueueMembership` (`prisma/schema.prisma:117-127`), and name the two service functions that also need a per-ticket check.
3. **Goal:** narrow the include graph. **Check:** replace `author: true` with `author: { select: { id: true, name: true } }` in the detail include and confirm `mapTicketDetail` still compiles (it only reads `.name`).
</content>

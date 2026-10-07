# Request Lifecycle

Four requests traced to the line. "Returns" describes what the code would send; these traces were read from source, not captured from a running server.

## Shared pattern

Every route file has the same shape: `withRouteErrorHandling(async () => { const session = await requireRouteSession(); const payload = await parseJson(request, schema); const { ticketId } = await context.params; return serviceFn(session, ticketId, payload); })`. Session first, then body, then params (for example `src/app/api/tickets/[ticketId]/status/route.ts:9-15`). Consequences:

- An unauthenticated request never parses its body (401 before 400).
- Success is always **200** with the service result as the body (`src/lib/http/route-helpers.ts:22`, `:26`).
- `parseJson` calls `request.json()` before Zod (`:17-20`); invalid JSON is a `SyntaxError`, which becomes a logged 500 (`:54-64`).

## Request 1: Create a new ticket

1. `src/app/api/tickets/route.ts:20-25`: `POST` → `requireRouteSession()` → `parseJson(request, createTicketSchema)`.
2. `src/lib/validation/ticket-schemas.ts:42-56`: subject 5-160, description 20-5000, requester/queue ids non-empty strings (not cuid-checked), enum priority/type/source, distinct `tagIds` (default `[]`).
3. `src/services/ticket-service.ts:266-386`, `createTicket()`:
   - `canModifyTickets` or 409 (`:282-284`).
   - `findPolicyForQueue(queueId)` (`src/repositories/queue-repository.ts:79-93`): newest policy for the queue, else the oldest default; none → 404 (`ticket-service.ts:287-291`). This read is outside the transaction.
   - `buildInitialSlaTracking(policy, now, "NEW")` (`:294`; `src/services/sla-service.ts:30-65`).
   - `prisma.$transaction` (`:296-379`): `createTicket` with nested tag links and SLA tracking (`:298-324`); status history, priority history and the `ticket.created` audit row in parallel (`:326-354`); assignment history if assigned (`:356-364`); an `URGENT_PRIORITY` escalation if priority is `URGENT` (`:366-376`); reload with the full include graph (`:378`).
4. `mapTicketDetail` (`:175-234`) shapes the response for the caller's role.
5. Returns **200** with the ticket detail.

Unknown `requesterId`, `queueId`, `assigneeId` or tag id makes a `connect` fail inside the transaction; Prisma's error is not an `AppError`, so the client sees a generic 500.

## Request 2: Add a public reply

1. `src/app/api/tickets/[ticketId]/replies/route.ts:9-15`.
2. `replySchema` (`ticket-schemas.ts:76-78`): body 1-5000 characters after trimming.
3. `src/services/ticket-service.ts:547-644`, `addPublicReply()`:
   - `assertCanReplyPublicly` (`:552`): agents, leads, managers, customers. Observers get 403.
   - Load and map the ticket, then `assertCanViewTicket` (`:553-555`).
   - Closed tickets → 409 (`:557-559`). Resolved tickets are accepted.
   - Transaction (`:562-637`): insert the reply (`:565-569`); compute `nextStatus`: customers → `WAITING_ON_CUSTOMER`, internal on `NEW` → `OPEN`, otherwise unchanged (`:571-572`); update the ticket, setting `firstResponseAt` on the first internal reply (`:574-578`); status history if it changed (`:580-591`); re-evaluate and upsert SLA tracking (`:593-624`); audit `reply.created` (`:626-634`).
4. Returns **200** with the updated detail.

Two things to notice: the customer-reply status is the opposite of the usual meaning (it parks the ticket as "waiting on customer" and pauses the SLA); and the transition is not checked against `allowedTransitions`.

## Request 3: Reassign a ticket to another assignee and queue

1. `src/app/api/tickets/[ticketId]/assign/route.ts:9-15`.
2. `assignmentSchema` (`ticket-schemas.ts:84-88`): `assigneeId` required but nullable, optional `queueId`, optional reason up to 280 characters.
3. `src/services/ticket-service.ts:785-836`, `reassignTicket()`:
   - `assertCanReassignTicket` (`:790`): leads and managers only.
   - Load the ticket outside the transaction (`:791`).
   - Transaction (`:793-829`): update `assigneeId` and `queueId` (`:795-798`); always write assignment history, even if the assignee did not change (`:800-806`); queue-transfer history only if the queue changed (`:808-816`); audit `ticket.assigned` with the raw input as metadata (`:818-826`).
4. Returns **200**.

Unlike `updateTicketMetadata`, this path does not switch the SLA policy when the queue changes, so the two ways to move a ticket between queues produce different SLA tracking.

## Request 4: Observer tries to add an internal note

1. `src/app/api/tickets/[ticketId]/notes/route.ts:9-15`: session, `internalNoteSchema` (`ticket-schemas.ts:80-82`), params.
2. `src/services/ticket-service.ts:651`: `assertCanAddInternalNote(session)`.
3. `src/lib/permissions/policies.ts:62-66`: `READ_ONLY_OBSERVER` is not in `canModifyTickets` → `forbidden("Only internal support staff can add internal notes.")`.
4. `src/lib/http/route-helpers.ts:41-52`: **403** `{ error: { code: "FORBIDDEN", message, details: undefined } }`.

This exact guard is unit-tested in `src/tests/unit/permissions.test.ts:6-18`.

## What the list endpoint actually accepts

`GET /api/tickets` and `GET /api/bootstrap` build their filter object from only five query parameters: `page`, `pageSize`, `sortBy`, `sortDirection`, `search` (`src/app/api/tickets/route.ts:9-15`, `src/app/api/bootstrap/route.ts:13-19`). The schema and repository support status, priority, queue, assignee, requester, tag, escalation, type and date-range filters (`ticket-schemas.ts:21-40`, `src/repositories/ticket-repository.ts:84-136`), but no route forwards them. Saved views store the full filter JSON, yet the UI applies only `filters.search` when a view is clicked (`src/components/support-hub-client.tsx:223-229`), so the other stored filters have no effect.

## Exercises

1. **Goal:** see the reply status inversion. **Check:** as the customer, reply to one of your `OPEN` tickets; the response's `status` is `WAITING_ON_CUSTOMER` and `sla.isPaused` is `true`. Propose the correct mapping (customer reply → `OPEN`; agent reply asking a question → `WAITING_ON_CUSTOMER`).
2. **Goal:** expose the unused filters. **Check:** extend `src/app/api/tickets/route.ts` to forward `status` via `searchParams.getAll("status")`; `GET /api/tickets?status=OPEN&status=PENDING` must then return only those statuses.
3. **Goal:** make a bad foreign key a 404. **Check:** `POST /api/tickets` with a random `requesterId` returns 500 today. Look the requester up first and throw `notFound()`, and confirm the response becomes 404.
</content>

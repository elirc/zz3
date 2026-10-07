# Domain Model

Schema: `prisma/schema.prisma` (371 lines, 19 models, 9 enums). The client is generated to `src/generated/prisma` (`:1-4`); the datasource URL comes from `prisma.config.ts:10-12`, not from the schema.

```mermaid
erDiagram
  User ||--o{ QueueMembership : belongs_to
  Queue ||--o{ QueueMembership : has
  User ||--o{ Queue : owns
  Requester ||--o{ Ticket : opens
  Queue ||--o{ Ticket : contains
  User ||--o{ Ticket : assigned_to
  Ticket ||--o{ Reply : has
  Ticket ||--o{ InternalNote : has
  Ticket ||--o{ TicketStatusHistory : records
  Ticket ||--o{ TicketPriorityHistory : records
  Ticket ||--o{ AssignmentHistory : records
  Ticket ||--o{ QueueTransferHistory : records
  Ticket ||--o| SLATrackingRecord : tracks
  SLAPolicy ||--o{ SLATrackingRecord : configures
  Ticket ||--o{ EscalationRecord : escalates
  Ticket ||--o{ TicketTag : maps
  Tag ||--o{ TicketTag : maps
  Ticket ||--o{ Attachment : stores
  Reply ||--o{ Attachment : stores
  InternalNote ||--o{ Attachment : stores
  User ||--o{ SavedView : owns
  Queue ||--o{ SavedView : scopes
  Ticket ||--o{ AuditLog : emits
  User ||--o{ AuditLog : acts
```

## Entity ownership map

| Model | Lines | Written by | Notes |
|---|---|---|---|
| `User` | `:78-100` | seed only | `role`, `isActive`; no password column (demo auth) |
| `Queue` | `:102-115` | seed only | `key @unique` |
| `QueueMembership` | `:117-127` | seed only | not used for authorization anywhere |
| `Requester` | `:129-139` | seed only | separate from `User`; customers are matched by **email** |
| `Ticket` | `:141-182` | `ticket-service.ts` create/update/status/reply/reassign/escalate; `sla-job-service.ts` | `ticketNumber` autoincrement |
| `Reply` | `:184-195` | `addPublicReply` (`ticket-service.ts:565-569`) | `isEdited` never set |
| `InternalNote` | `:197-206` | `addInternalNote` (`:660-664`) | |
| `TicketStatusHistory` | `:208-218` | create, reply (when status changes), status change | not written by `escalateTicket` |
| `TicketPriorityHistory` | `:220-230` | create, metadata update | |
| `AssignmentHistory` | `:232-242` | create (if assigned), metadata update, reassign | |
| `QueueTransferHistory` | `:244-254` | metadata update, reassign | |
| `SLAPolicy` | `:256-270` | seed only | per-queue or `isDefault` |
| `SLATrackingRecord` | `:272-290` | create, updates, reply, status change, SLA job | `ticketId @unique` |
| `EscalationRecord` | `:292-307` | create (urgent), metadata update (to urgent), status → ESCALATED, escalate route, SLA job | status never leaves `OPEN` |
| `Tag`, `TicketTag` | `:309-324` | seed; create/update replace tag links | |
| `Attachment` | `:326-342` | seed only | read-only in the app |
| `SavedView` | `:344-355` | `createSavedView` | `filters` JSON validated by `ticketFiltersSchema` |
| `AuditLog` | `:357-371` | every ticket-service mutation | not written by the SLA job |

## Ticket timestamps and denormalized fields

`Ticket` carries copies of SLA data: `firstResponseDueAt`/`resolutionDueAt` (`:158-159`) duplicate `SLATrackingRecord`'s fields (`:278-279`); `firstResponseAt`/`resolvedAt` (`:160-161`) parallel `actualFirstResponseAt`/`actualResolutionAt` (`:280-281`). Services usually read the tracking record and fall back to the ticket columns (for example `ticket-service.ts:449-452`). Two places can drift:

- `changeTicketStatus` writes `resolvedAt` on the ticket (`:708`) and `actualResolutionAt` on tracking (`:743`), but reopening to `OPEN` clears `ticket.resolvedAt` (`:708`) while tracking keeps the old `actualResolutionAt` (`:743` uses the previous value), so the resolution SLA stays `MET` after a reopen.
- `addPublicReply` sets `firstResponseAt` for the first internal reply (`:576-577`); nothing else ever sets it.

`isEscalated` is set by four code paths and never cleared, even after `ESCALATED → OPEN`.

## Enums and who moves them

| Enum | Values | Notes |
|---|---|---|
| `Role` (`:10-16`) | 5 | |
| `TicketStatus` (`:18-26`) | 7 | edges in `src/services/ticket-workflow.ts:14-22`; `addPublicReply` changes status without consulting the table, and `escalateTicket` changes it without writing a status-history row |
| `TicketPriority` (`:28-33`) | 4 | `URGENT` auto-escalates (`ticket-workflow.ts:44-45`) |
| `SLAState` (`:56-62`) | 5 | computed by `src/lib/utils/dates.ts:9-30` |
| `EscalationStatus` (`:64-69`) | 4 | only `OPEN` is written |
| `EscalationTrigger` (`:71-76`) | 4 | client may pass any trigger, including `SLA_BREACH`, to the escalate route (`ticket-schemas.ts:95-100`) |

## SLA model in practice

1. At creation, `buildInitialSlaTracking` sets due dates from the policy minutes (`src/services/sla-service.ts:30-65`).
2. Each later evaluation (`:67-100`) recomputes only *states*: `MET` if the actual timestamp exists, `PAUSED` if the status is a pause status, `BREACHED` if past due, `AT_RISK` within the threshold, else `HEALTHY` (`dates.ts:9-30`).
3. Pausing records `pausedAt` (`sla-service.ts:78`) but never adds to `accumulatedPauseMs` and never pushes due dates, so pauses do not extend the SLA.
4. Changing queue in `updateTicketMetadata` swaps `policyId` (`ticket-service.ts:462`) but keeps the old due dates (`:463-464`).

## Exercises

1. **Goal:** see the reopen drift. **Check:** resolve a ticket, then move it to `OPEN`. `GET` the ticket: `resolvedAt` is `null` but `sla.resolutionState` is still `MET`.
2. **Goal:** confirm pause does not extend. **Check:** create a ticket, move it to `PENDING`, wait past `resolutionDueAt` (or set it in the database), move it back to `OPEN`; the resolution state becomes `BREACHED` immediately.
3. **Goal:** design pause accounting. **Check:** write the code that, on leaving a pause status, adds `now - pausedAt` to `accumulatedPauseMs` and pushes both due dates by the same amount; list the three service functions that must call it.
</content>

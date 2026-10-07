# Auth And Permissions

Support Hub uses a deliberately lightweight cookie session so the codebase can teach RBAC and workflow boundaries without an external auth SDK. This document shows exactly what that session does and does not guarantee.

## Session flow

- Cookie name `support-hub-session` (`src/lib/auth/session.ts:17`).
- `readSession()` (`:21-34`) reads the cookie and returns `JSON.parse(raw)` cast to `SessionUser`; invalid JSON returns `null`. There is no signature, no expiry, and no database lookup.
- `requireSession()` (`:36-44`) throws `unauthorized()` (401, `src/lib/http/errors.ts:16-17`) when `readSession()` returns null. Every API route calls it through `requireRouteSession()` (`src/lib/http/route-helpers.ts:68`), except `GET /api/session`.
- `writeSessionCookie(session)` (`:46-53`) stores the JSON with `httpOnly`, `sameSite: "lax"`, `path: "/"`. No `secure` flag and no `maxAge`, so it is a browser-session cookie sent over plain HTTP too.
- First visit: `src/app/page.tsx:9-13` calls `getOrCreateSessionPayload()` (`src/services/session-service.ts:17-32`), which writes a session for the first active user returned by `listSessionUsers()` (ordered by role, then name, `src/repositories/user-repository.ts:20-25`).
- `GET /api/session` (`src/app/api/session/route.ts:12-36`) does the same for API clients: no cookie → sign in as the first user.
- `PATCH /api/session` (`:38-43`) requires *a* session and then switches to any active user id via `switchSessionUser()` (`session-service.ts:34-58`). The only check is that the user exists and is active (`:41-43`).

Because the role and email come from the cookie and are never re-read, deactivating a user (`isActive = false`) does not end an existing session, and changing a user's role does not affect a session already holding the old role.

## Centralized authorization

Role predicates in `src/lib/permissions/policies.ts`:

| Predicate | Roles | Lines |
|---|---|---|
| `isInternalUser` / `canViewInternalNotes` | agent, lead, manager, observer | `:15-24` |
| `canManageQueues` | lead, manager | `:26-27` |
| `canSeeSystemDashboards` | lead, manager, observer | `:29-30` |
| `canModifyTickets` | agent, lead, manager | `:32-33` |
| `canEscalateTickets` | agent, lead, manager | `:35-36` |
| `canReassignTickets` | lead, manager | `:38-39` |

Guards that throw `forbidden()` (403): `assertCanViewTicket` (`:41-54`), `assertCanReplyPublicly` (`:56-60`, internal modifiers or customers), `assertCanAddInternalNote` (`:62-66`), `assertCanChangeStatus` (`:68-72`), `assertCanReassignTicket` (`:74-78`), `assertCanEscalateTicket` (`:80-84`), `assertCanViewDashboards` (`:86-90`).

`createTicket` and `updateTicketMetadata` use `canModifyTickets` directly and throw `conflict()` (409) on failure (`src/services/ticket-service.ts:282-284`, `:403-405`), so a permission denial on those two endpoints arrives as 409 instead of 403.

## Where checks fire

| Service function | Check | Line |
|---|---|---|
| `listTickets` | customers scoped by `requesterEmail` | `ticket-service.ts:248` |
| `getTicketDetail` | `assertCanViewTicket` after loading and mapping | `:259-264` |
| `addPublicReply` | `assertCanReplyPublicly`, then `assertCanViewTicket` | `:552-555` |
| `addInternalNote` | `assertCanAddInternalNote` | `:651` |
| `changeTicketStatus` | `assertCanChangeStatus`, transition table | `:694-696` |
| `reassignTicket` | `assertCanReassignTicket` | `:790` |
| `escalateTicket` | `assertCanEscalateTicket` | `:848` |
| `getOverviewDashboard` | `assertCanViewDashboards` | `src/services/dashboard-service.ts:7` |
| `createSavedView` | non-leads cannot share (silently forced to `false`) | `src/services/saved-view-service.ts:25` |

Internal roles see every ticket (`policies.ts:42-44`); there is no queue-membership scoping even though `QueueMembership` exists in the schema (`prisma/schema.prisma:117-127`).

## Senior-review findings

1. **Unsigned identity cookie** (section 1). Everything downstream trusts `session.role` and `session.email`. Fix: store only an opaque session id (or sign the payload) and load role/email from the database on each request.
2. **Free user switching** via `PATCH /api/session`. A customer-portal session can switch to the manager. Gate it behind a development flag.
3. **Reassignment bypass** through `PATCH /api/tickets/[ticketId]` (`ticket-service.ts:403`, `:427-428`): agents can change `assigneeId` and `queueId` although `reassignTicket` forbids them. Either drop those fields from `updateTicketSchema` (`src/lib/validation/ticket-schemas.ts:66-67`) or apply `assertCanReassignTicket` when they are present.
4. **Unvalidated assignees.** Neither path checks that `assigneeId` belongs to an internal, active user; the customer-portal user's id is accepted.
5. **Customer-visible internals.** `mapTicketDetail` returns `escalations` (trigger, status, reason, owner) and SLA state to customers (`ticket-service.ts:210-223`).
6. **403 vs 404 enumeration.** `getTicketDetail` loads by id first; a customer gets 404 for nonexistent ids and 403 for other customers' tickets (`:236-244`, `policies.ts:53`), which reveals which ids exist.

## Multi-tenancy note

Multi-tenancy is intentionally out of scope (one company's support desk). To add it: put `tenantId` on `Queue`, `Requester`, `Ticket`, `Tag`, `SLAPolicy`, `SavedView` and `User`; carry it in the session (after fixing finding 1, since a forgeable cookie would make tenant isolation forgeable too); and pass it into every repository factory so `listTickets`, `findWorkflowTicket`, `listQueues`, `listRequesters` and the dashboard query filter by it.

## Exercises

1. **Goal:** see that deactivation does not end sessions. **Check:** sign in as an agent, set that user's `isActive` to `false`, and call `GET /api/tickets`. Expect 200. Explain which line would have to change (`session.ts:30` trusts the cookie).
2. **Goal:** escalate via user switching. **Check:** as the customer `lena.ortiz@acmehealth.test`, `PATCH /api/session` with the manager's id; the response's `session.role` is `SUPPORT_MANAGER`.
3. **Goal:** fix the 409/403 mismatch. **Check:** change the two `conflict()` calls at `ticket-service.ts:283` and `:404` to `forbidden()`; an observer posting to `/api/tickets` then receives 403 `FORBIDDEN`.
</content>

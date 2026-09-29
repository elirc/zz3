# Trace lab

A trace is a compact runtime story. Include the request, actor, parsed result, service entry, database calls, and audit outcome. If one column is unknown, label it as a limit; do not fill it with an assumption. This habit scales to production incident debugging.

Trace A: a valid internal user submits a new ticket with tags `a,b`. Route validation passes, service opens a transaction, nested rows are created, SLA data is written, and audit history records creation. Trace B: the same user submits tags `a,a`. Validation fails, service is never called, and no ticket, tag join, SLA, or audit row exists.

Trace C: metadata update supplies a valid subject and omits `tagIds`; validation passes and the service leaves existing joins alone. Trace D: metadata update uses an empty array; validation passes and the transaction deletes joins, creating none. Trace E: metadata update uses `a,b,a`; validation fails before the delete-many operation, so existing tags remain intact. This before/after distinction is the practical value of early collection validation.

Add authorization to the trace: a portal customer may be rejected by `canModifyTickets` even with a valid unique array. Add data existence: an internal user may pass uniqueness but reference an unknown tag and receive a database/reference error. These are different failure boundaries and should produce distinct tests and operational explanations.

Put the traces in a table with columns for actor, command, schema result, service entry, database writes, and audit effect. The duplicate update row should stop at schema result. The empty update row should reach the transaction and clear joins. This table is also a debugging lab: if observed calls differ from predicted calls, the mismatch identifies the layer whose contract needs inspection.

Study links: [production schemas](../src/lib/validation/ticket-schemas.ts), [executed runtime tests](../tests/runtime-schema.test.mjs), and [original schema](snapshots/src/lib/validation/ticket-schemas.ts).

| Input after authorization | Schema result | Expected next boundary |
|---|---|---|
| Create with distinct `a,b` | Accept | Service creates joins |
| Create with duplicate `a,a` | Reject | No service invocation |
| PATCH subject only | Accept; tags absent | Preserve existing joins |
| PATCH empty tag array | Accept | Clear existing joins |
| PATCH duplicate `a,b,a` | Reject at tagIds | Preserve existing state |
| Empty PATCH object | Reject | No service invocation |

Only the schema column was executed in this verification. Service effects
are predictions grounded in the route and service source, not observed SQL.

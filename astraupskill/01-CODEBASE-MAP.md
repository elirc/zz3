# Codebase map

Use this map as a working index: source route, schema boundary, service transaction, repository write, and Prisma constraint form one CRUD path. The important question is where duplicate identity first becomes observable.

The client sends ticket payloads to route handlers under `src/app/api/tickets`. The route parses the body with `createTicketSchema` or `updateTicketSchema`, then calls `createTicket` or `updateTicketMetadata` in `src/services/ticket-service.ts`. The service opens a Prisma transaction, creates or updates the ticket, writes tag join rows, recalculates SLA tracking, and records audit/history records. `ticket-repository.ts` keeps query shapes in one place.

The defect is at the first boundary. The schemas checked that each tag id was a nonempty string but did not check identity uniqueness. The create service maps every id to a nested relation create, and metadata updates delete old joins then create one row per supplied id. A duplicate array is therefore malformed domain input even though each individual element is shaped correctly.

The map teaches a useful layering rule: Zod owns shape and collection invariants; the service owns workflow and authorization; Prisma owns durable uniqueness. The new refinement belongs in both schemas because create and update are separate entry points. A reviewer should verify that the client cannot bypass the update schema and that internal service callers still provide deduplicated input or receive a database error if they bypass validation.

When mapping any collection field, follow one element all the way to persistence and then follow a duplicate. Ask whether the duplicate is meaningful, harmless, or invalid. Record the answer in the schema, service, and database layers. This method applies to tag ids, assignees, queue memberships, and attachment references, so the lesson transfers beyond zz3.

Study links: [production schemas](../src/lib/validation/ticket-schemas.ts), [executed runtime tests](../tests/runtime-schema.test.mjs), and [original schema](snapshots/src/lib/validation/ticket-schemas.ts).

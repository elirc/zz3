# zz3 CRUD upskill

This is a deliberately bounded lesson in relation input integrity. It connects schema behavior to actual service traces without claiming a complete security or database audit.


zz3 is a Next.js support hub with Zod request validation, Prisma repositories, ticket workflows, tags, replies, SLA tracking, and audit history. This bounded improvement closes a relation integrity gap: a ticket create or metadata update accepted duplicate tag ids. The workflow later creates tag join rows, where duplicates can violate the composite uniqueness rule or produce confusing retry behavior. Validation should reject duplicate relation identities before a transaction begins.

The staged change adds a uniqueness refinement to both `createTicketSchema` and `updateTicketSchema`, then tests the real schemas with duplicate and valid-shaped inputs. Study the route boundary, schema, service, repository, and Prisma model together. Follow the tag ids from JSON input to `ticketTags.create`; the data boundary is the array itself, while the database remains the final constraint.

Run the focused Vitest command when dependencies are available. The staged evidence records whether it ran, and the course states the limits. The original schema is retained in the linked snapshot so you can compare the accepted change with its baseline. Use the chapters to practice traces, before/after snippets, authorization context, relation ownership, and honest verification.

Keep a change journal with the input, validation result, service call, and durable effect. That trace helps a junior understand why a small Zod refinement matters and helps a senior reviewer decide whether database or service defenses are still needed. The goal is independent judgment about where a CRUD invariant belongs.

Study links: [production schemas](../src/lib/validation/ticket-schemas.ts), [executed runtime tests](../tests/runtime-schema.test.mjs), and [original schema](snapshots/src/lib/validation/ticket-schemas.ts).

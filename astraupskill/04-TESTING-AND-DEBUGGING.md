# Testing and debugging

Use the test output as evidence about one contract at a time. A schema test can prove rejection and acceptance, while a transaction test can prove which writes happen. Combining those claims without running both creates misleading confidence.

The focused tests use Vitest and import the real `createTicketSchema` and `updateTicketSchema`. The create case supplies a valid subject, description, requester, queue, enums, and duplicate tag ids; only the collection invariant should fail. The update case supplies only duplicate tags, which proves the optional field refinement runs when present. Existing malformed intake coverage remains intact.

When debugging, inspect the parsed issue path and message rather than only the boolean. If duplicate create input succeeds, check whether the refinement was attached after `.default` and whether the wrong schema is imported by the route. If create rejects but update succeeds, inspect the two definitions independently. If service calls still create duplicates, identify an internal caller bypassing Zod and decide whether to add a service assertion or rely on the Prisma constraint.

The command is `npm test -- --run src/tests/unit/ticket-schemas.test.ts` from the staged project, subject to the installed Vitest version. No live database is needed for these cases. The test proves validation behavior; it does not prove Prisma nested writes, foreign keys, or authorization middleware.

Capture the command output in the check record with a unique label and state whether it passed, failed, or was unavailable. A missing dependency is evidence about environment readiness, not a passing test. This honesty lets Astra choose the next check without confusing source inspection with runtime proof. Once dependencies exist, the two new cases should run alongside the existing malformed payload test.

Study links: [production schemas](../src/lib/validation/ticket-schemas.ts), [executed runtime tests](../tests/runtime-schema.test.mjs), and [original schema](snapshots/src/lib/validation/ticket-schemas.ts).

The executed alternative is `node --experimental-vm-modules --test
tests/runtime-schema.test.mjs` with Node 22.16.0. It loads the actual TypeScript
schema and actual Zod 4.3.6. Seven tests passed: duplicate create, duplicate
update, clear/empty PATCH rules, create defaults, omitted PATCH tags,
distinct ordered ids, and the duplicate issue path. The helper only replaces
module loading; it does not copy the schema predicate or simulate Zod.

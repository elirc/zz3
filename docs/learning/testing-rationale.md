# Testing Rationale

Six test files: five Vitest unit files under `src/tests/unit/` and one Node test-runner file, `tests/runtime-schema.test.mjs`. None touches a database or a route handler. Outcomes below are what the assertions expect; the suite was not re-run for this document.

## Runner wiring

- `npm test` is `vitest run --coverage` (`package.json:10`); coverage uses v8 with text and HTML reporters (`vitest.config.ts:9-12`).
- `environment: "node"`, `globals: true`, setup file `src/tests/setup.ts` which loads `@testing-library/jest-dom/vitest` (`vitest.config.ts:6-8`, `src/tests/setup.ts:1`).
- No `include` override: Vitest's default glob also matches `tests/runtime-schema.test.mjs`, which uses `node:test`; whether your Vitest version tolerates a file with no Vitest suites was not verified here. Run it directly with `node --test tests/runtime-schema.test.mjs`. It resolves the real `zod` package, or the path in `CRUD_ZOD_PATH` (`:10-12`).

## `src/tests/unit/permissions.test.ts` — observers cannot add internal notes

- Asserts `assertCanAddInternalNote` throws for `READ_ONLY_OBSERVER` (`:10-17`).
- Blind spots: one guard and one role. It cannot catch the reassignment bypass, because that bug lives in which guard `updateTicketMetadata` calls (`src/services/ticket-service.ts:403`), not in a guard's logic.

## `src/tests/unit/ticket-schemas.test.ts` — malformed intake and duplicate tags

- Three cases: a payload with five bad fields fails (`:10-21`), duplicate `tagIds` fail on create (`:24-36`) and on update (`:38-41`).
- Blind spots: ids are only `min(1)` strings (`src/lib/validation/ticket-schemas.ts:45-47`); nothing tests that a nonexistent id is handled (it becomes a 500).

## `src/tests/unit/ticket-workflow.test.ts` — closed cannot jump to pending

- Asserts `CLOSED → PENDING` throws (`:10-12`).
- Blind spots: same-status transitions pass silently (`src/services/ticket-workflow.ts:25-27`), which is what allows duplicate escalations; and the reply path never calls this function.

## `src/tests/unit/portal-visibility.test.ts` — customer cannot view another requester's ticket

- Builds a full `TicketDetail` (`:6-43`) and asserts the policy throws for a different email (`:46-60`).
- Blind spots: there is no positive case (the owner can view); the test cannot detect that the identity it relies on is forgeable, nor that `escalations` are returned to customers who *are* allowed to view.

## `src/tests/unit/sla-service.test.ts` — pending pauses the clock

- Builds initial tracking and evaluates `PENDING` 20 minutes later; expects `isPaused` and `PAUSED` resolution state (`:19-33`).
- Blind spots: nothing checks that time spent paused extends the deadline, which is the main thing a pause should do, and which the code does not do (`src/services/sla-service.ts:83` returns `accumulatedPauseMs` unchanged).

## `tests/runtime-schema.test.mjs` — real Zod over the real schema file

Seven `node:test` cases loaded through `tests/helpers/load-typescript.mjs` with `zod` stubbed to the real package (`:12`):

1-2. Duplicate tag ids rejected on create and update (`:18-23`).
3. Empty `tagIds` accepted on create and update; an empty update object rejected (`:24-28`).
4. Omitted tags default to `[]` on create (`:30-34`).
5. Omitted tags stay absent on a non-empty update (`:36-39`).
6. Distinct ids keep their order (`:41-45`).
7. The duplicate error points at `tagIds` with the expected message (`:47-52`).

These pin the "omitted vs empty" semantics that `updateTicketMetadata` relies on when it decides whether to replace tag links (`src/services/ticket-service.ts:429-437`).

## What the suite does not cover

- Any service function that writes (`createTicket`, `addPublicReply`, `changeTicketStatus`, `reassignTicket`, `escalateTicket`, `updateTicketMetadata`).
- The session layer (`src/lib/auth/session.ts`), including forged cookies.
- The dashboard aggregation and queue summaries.
- `runSlaEvaluationJob`.

## Exercises

1. **Goal:** pin the pause bug. **Check:** add an SLA test that pauses at minute 10, resumes at minute 70 with `existing.pausedAt` set, and expects the first-response due date to move by 60 minutes. It fails today; it passes once pause accounting is implemented.
2. **Goal:** test the same-status rule. **Check:** add `expect(() => assertValidStatusTransition("ESCALATED", "ESCALATED")).not.toThrow()` to document today's behavior, then decide whether it should throw instead.
3. **Goal:** cover a write path without a database. **Check:** use the `.mjs` loader to load `src/services/ticket-service.ts` with stubbed `@/lib/db/prisma` (a `$transaction` that calls back with a recording repository) and assert that an agent's `updateTicketMetadata` with `assigneeId` is refused once you add the reassignment guard.
</content>

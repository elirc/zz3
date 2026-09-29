# Worked change

The worked trace starts at parsed input and ends before persistence. That placement is useful: it demonstrates a cheap deterministic rejection while preserving the existing transaction for valid commands. It also leaves room for a later service harness.

Before, `tagIds: z.array(z.string().min(1)).default([])` accepted `['tag-1', 'tag-1']`. During create, the service mapped both values into nested `ticketTags.create` objects. During metadata update, it deleted existing joins and recreated both. Depending on the database constraint and Prisma behavior, the request could fail late or leave a confusing client error after other work had started.

After, create uses the same array validation plus `.refine((ids) => new Set(ids).size === ids.length, { message: 'Duplicate tag ids are not allowed.' })`. Update applies the equivalent optional refinement. A valid array remains unchanged; an empty array still means clear all tags. The tests call both actual schemas and assert `safeParse(...).success` is false for duplicates.

This is a bounded correctness change. It does not alter ticket authorization, queue transfers, SLA calculations, or tag lookup. The database remains responsible for unknown ids and final uniqueness. A code review should inspect the before/after source, the exact error boundary, and whether both public CRUD commands received the fix. A single create test would miss duplicate metadata updates.

The before/after code is intentionally small because the invariant is precise. No client component, repository query, or migration was changed. This keeps the review focused on the command boundary and avoids silently changing how tags are ordered or displayed. If product later wants normalization, it can add a separate decision and tests that document why silently removing duplicates is acceptable.

Study links: [production schemas](../src/lib/validation/ticket-schemas.ts), [executed runtime tests](../tests/runtime-schema.test.mjs), and [original schema](snapshots/src/lib/validation/ticket-schemas.ts).

For a concrete PATCH, compare `{"subject":"Updated subject"}` with
`{"tagIds":[]}`. The former preserves existing tags; the latter clears them.
`{"tagIds":["a","a"]}` now returns a schema issue at `tagIds` before the
route calls the service. The executed test checks that issue path as well as
rejection, so a failure in an unrelated required field cannot stand in for
the intended duplicate check.

# Solutions and review

Separate the solution from the practice prompt so a learner can attempt the decision independently. The reviewer’s job is to inspect identity, authorization, data existence, and transaction effects in that order, then record which evidence supports each conclusion.



Reviewers should first identify the relation key and then inspect where the command is rejected. A solution is incomplete if it describes only the happy path.

Expected outcomes: empty arrays pass, one distinct id passes, repeated ids fail, omitted optional update tags pass when another valid update field is present; an entirely empty PATCH still fails, and a mixed repeated array fails. The solution should reject with a schema issue before `ticket-service.ts` opens its Prisma transaction. It should not deduplicate silently unless the product explicitly chooses normalization.

Review with this rubric: both CRUD schemas covered (25%), collection identity rule correct (25%), valid clear/omit cases preserved (15%), runtime tests meaningful (20%), limits and database responsibility explicit (15%). Reject a solution that checks only the client because direct API callers can submit malformed data. Reject one that removes the database unique constraint because validation cannot protect concurrent transactions.

A senior review asks what happens to existing duplicate rows. The staged change does not migrate or delete them; it prevents new malformed commands and leaves reconciliation as an explicit data task. It also asks whether tags are authorized for the actor and whether unknown ids produce a safe foreign-key error. Keeping those questions separate makes the patch easier to verify and teaches sound CRUD boundaries.

Study links: [production schemas](../src/lib/validation/ticket-schemas.ts), [executed runtime tests](../tests/runtime-schema.test.mjs), and [original schema](snapshots/src/lib/validation/ticket-schemas.ts).

For the three-distinct-ids exercise, expect the parsed array to retain all
three ids in the supplied order. For the whitespace exercise, `min(1)`
accepts a space: it counts characters and does not trim. That is a separate
reference-validation question, not evidence that duplicate detection failed.
For the bypass exercise, a caller invoking the service directly does not run
Zod automatically. Identify that trust boundary before claiming validation
protects every possible caller. The composite Prisma primary key is the
durable safeguard; this patch adds a clearer earlier rejection for API input.

# Practice

The exercises move from prediction to implementation to review. Keep a separate answer key for your own work: first state what should happen, then inspect the actual trace, and only then change code. This order trains debugging rather than guess-and-check editing.

Record why each expected result follows from the schema contract.

Start with a small table of input arrays and expected outcomes. Keep the actor and endpoint beside each array so validation and authorization do not blur together.

Predict these outcomes: create with `[]`, create with `['a']`, create with `['a','a']`, update with a valid subject and no `tagIds`, update with `tagIds: []`, and update with `['a','b','a']`. Explain why empty means clear, omission means leave unchanged, and repetition means malformed relation intent. Then run the focused tests and compare the observed Zod result with your prediction.

Next, add a test for three distinct ids and assert success. Add a test for whitespace ids and decide whether the current string schema should trim them; do not broaden this patch without evidence from product rules. Build a fake service call that receives an already parsed object with duplicate ids and document whether the service should defend itself. That exercise exposes the boundary between external validation and trusted internal commands.

For graduated practice, inspect the Prisma schema’s ticket-tag uniqueness. Simulate two concurrent callers that both pass validation. Explain why validation cannot prove concurrency safety and why the database constraint remains necessary. Write a review note that names authorization, collection validation, foreign-key existence, and transaction rollback as separate concerns.

Study links: [production schemas](../src/lib/validation/ticket-schemas.ts), [executed runtime tests](../tests/runtime-schema.test.mjs), and [original schema](snapshots/src/lib/validation/ticket-schemas.ts).

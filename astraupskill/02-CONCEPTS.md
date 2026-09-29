# Concepts: collection CRUD

The examples are intentionally concrete because collection invariants are easy to describe vaguely. Write the actual array and relation key before choosing a fix; that makes tradeoffs reviewable and keeps the lesson grounded in zz3’s ticket tags.

Read the schema and tests before changing the workflow. The key lesson is that one request can contain many identities, and each identity participates in a durable relation.

CRUD is relational even when the request is JSON. A ticket is the parent aggregate, and tags are child join records identified by `(ticketId, tagId)`. The array `tagIds` is a create/update command, not just display text. If the same logical id appears twice, the command asks for two copies of one relation. Rejecting it at validation makes the operation deterministic and avoids relying on transaction rollback for ordinary client mistakes.

The refinement checks `new Set(ids).size === ids.length`. It preserves order and values; it only rejects repeated identity. Empty arrays remain valid because clearing tags is a legitimate update. Unknown tag ids remain a separate database/reference validation concern. Authorization is also separate: `canModifyTickets` decides who may mutate internal metadata, while the schema decides whether the mutation is coherent.

Tradeoffs matter. Silently deduplicating would be forgiving, but it could conceal a client bug and make audit payloads differ from the user’s request. Rejecting is clearer for a learning-focused internal tool. The database unique constraint remains necessary for callers that bypass Zod and for concurrent writes. The refinement improves the first failure boundary; it does not replace durable constraints or transaction semantics.

Study links: [production schemas](../src/lib/validation/ticket-schemas.ts), [executed runtime tests](../tests/runtime-schema.test.mjs), and [original schema](snapshots/src/lib/validation/ticket-schemas.ts).

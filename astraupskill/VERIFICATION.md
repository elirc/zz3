# Verification

Seven runtime tests passed against the actual ticket schemas and real Zod
4.3.6. Read the [captured output](evidence/astra-crud-b01-schema.log) and
[command record](evidence/results.json). The tested cases cover duplicate
create and update input, clear and empty-PATCH behavior, omitted create tags
defaulting to an empty array, omitted tags in a subject-only PATCH, distinct
ordered identities, and a validation issue whose path is `tagIds`.

Run `node --experimental-vm-modules --test tests/runtime-schema.test.mjs`
from the project root using Node 22.16.0. The test normally resolves this
project's declared `zod` dependency. During this verification the explicit
`CRUD_ZOD_PATH` environment override pointed to an existing Zod 4.3.6 install
in another isolated staging project, avoiding a second dependency download.
The captured record shows that exact path. It is an optional test-runner
override, not a dependency hardcoded into delivered source. Install this
project's lockfile dependencies before running the command without it.

The [runtime loader](../tests/helpers/load-typescript.mjs) reads production
TypeScript and executes it in a VM after Node's type transformation. The
[runtime suite](../tests/runtime-schema.test.mjs) supplies the real Zod module;
it does not reproduce the validator or return canned parse results. This
checks runtime behavior, not TypeScript static types. The original Vitest
suite was extended but was not executed because its dependencies were not
restored. Full typecheck, application build, and browser tests were not run.

No Prisma transaction, database uniqueness constraint, foreign key,
authorization middleware, or HTTP request was executed by these tests.
Route and service inspection confirms where the schema is called and how
tag arrays become join writes; those observations explain the fix but do
not substitute for integration tests. The [original schema snapshot](snapshots/src/lib/validation/ticket-schemas.ts)
allows a reviewer to reproduce the earlier acceptance of duplicate ids.

For a later integration exercise, submit an authenticated duplicate PATCH
to a disposable database, assert the validation response, and inspect that
existing joins remain unchanged. Then test a distinct but nonexistent tag id
separately. Those cases explore different boundaries and should not be
combined into one broad claim that every malformed relation is now safe.

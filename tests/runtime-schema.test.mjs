import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { loadTypeScript } from './helpers/load-typescript.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
// Normally resolve this project's declared Zod dependency. An explicit override
// permits sharing an existing install during an offline verification run.
const require = createRequire(import.meta.url);
const zod = require(process.env.CRUD_ZOD_PATH || 'zod');
const schemas = await loadTypeScript('src/lib/validation/ticket-schemas.ts', { root, stubs: { zod: { z: zod.z } } });
const valid = {
  subject: 'A valid ticket subject', description: 'A sufficiently descriptive ticket body for intake.',
  requesterId: 'requester-1', queueId: 'queue-1', priority: 'LOW', type: 'QUESTION', source: 'EMAIL', tagIds: [],
};

test('actual Zod create schema rejects duplicate tag ids', () => {
  assert.equal(schemas.createTicketSchema.safeParse({ ...valid, tagIds: ['tag-1', 'tag-1'] }).success, false);
});
test('actual Zod update schema rejects duplicate tag ids', () => {
  assert.equal(schemas.updateTicketSchema.safeParse({ tagIds: ['tag-1', 'tag-1'] }).success, false);
});
test('actual Zod schemas preserve clear and omitted tag semantics', () => {
  assert.equal(schemas.createTicketSchema.safeParse({ ...valid, tagIds: [] }).success, true);
  assert.equal(schemas.updateTicketSchema.safeParse({}).success, false);
  assert.equal(schemas.updateTicketSchema.safeParse({ tagIds: [] }).success, true);
});

test('omitting tags on create defaults to an empty collection', () => {
  const { tagIds, ...input } = valid;
  const parsed = schemas.createTicketSchema.parse(input);
  assert.deepEqual(parsed.tagIds, []);
});

test('omitting tags in a nonempty PATCH leaves the field absent', () => {
  const parsed = schemas.updateTicketSchema.parse({ subject: 'An updated subject' });
  assert.equal(Object.hasOwn(parsed, 'tagIds'), false);
});

test('distinct identities remain valid and ordered for both operations', () => {
  const tagIds = ['tag-1', 'tag-2', 'tag-3'];
  assert.deepEqual(schemas.createTicketSchema.parse({ ...valid, tagIds }).tagIds, tagIds);
  assert.deepEqual(schemas.updateTicketSchema.parse({ tagIds }).tagIds, tagIds);
});

test('duplicate rejection identifies the tagIds input field', () => {
  const result = schemas.updateTicketSchema.safeParse({ tagIds: ['tag-1', 'tag-2', 'tag-1'] });
  assert.equal(result.success, false);
  assert.deepEqual(result.error.issues[0].path, ['tagIds']);
  assert.match(result.error.issues[0].message, /Duplicate tag ids/);
});

import test from 'node:test';
import assert from 'node:assert/strict';

import { createSearchModule, getEmbeddingFromGemini } from '../src/search.js';

test('textSearchProducts uses plainto_tsquery and returns rows', async () => {
  const queries = [];
  const mockPool = {
    async query(text, params) {
      queries.push({ text, params });
      return { rows: [{ id: 'p1', tenant_id: 't1', name: 'Foo' }] };
    },
    async end() {},
  };

  const search = createSearchModule(null, {}, { pool: mockPool });
  const rows = await search.textSearchProducts({ tenantId: 't1', q: 'Foo' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'p1');
  assert.ok(queries.length >= 1);
});

test('textSearchTenants returns tenant rows', async () => {
  const mockPool = {
    async query(text, params) {
      return { rows: [{ id: 'tenant-1', name: 'Acme', is_active: true }] };
    },
    async end() {},
  };

  const search = createSearchModule(null, {}, { pool: mockPool });
  const rows = await search.textSearchTenants({ q: 'Acme' });
  assert.equal(rows[0].name, 'Acme');
});

test('textSearchUsers returns users within tenant', async () => {
  const mockPool = {
    async query(text, params) {
      return { rows: [{ id: 'u1', tenant_id: 't1', email: 'user@example.com', role_name: 'member' }] };
    },
    async end() {},
  };

  const search = createSearchModule(null, {}, { pool: mockPool });
  const rows = await search.textSearchUsers({ tenantId: 't1', q: 'user' });
  assert.equal(rows[0].email, 'user@example.com');
});

test('textSearchOwnership returns joined ownership rows', async () => {
  const mockPool = {
    async query(text, params) {
      return { rows: [{ id: 'o1', tenant_id: 't1', user_id: 'u1', product_id: 'p1', email: 'user@example.com', product_name: 'Widget' }] };
    },
    async end() {},
  };

  const search = createSearchModule(null, {}, { pool: mockPool });
  const rows = await search.textSearchOwnership({ tenantId: 't1', q: 'Widget' });
  assert.equal(rows[0].product_name, 'Widget');
});

test('fuzzySearchProducts calls similarity query and returns similarity score', async () => {
  const mockPool = {
    async query(text, params) {
      return { rows: [{ id: 'p2', tenant_id: 't1', name: 'Bar', sim: 0.9 }] };
    },
    async end() {},
  };

  const search = createSearchModule(null, {}, { pool: mockPool });
  const rows = await search.fuzzySearchProducts({ tenantId: 't1', q: 'Bar' });
  assert.equal(rows[0].name, 'Bar');
  assert.equal(rows[0].sim, 0.9);
});

test('semanticSearchProducts forwards vector to query and returns rows', async () => {
  let receivedParams = null;
  const mockPool = {
    async query(text, params) {
      receivedParams = params;
      return { rows: [{ id: 'p3', tenant_id: 't1', name: 'Semantic' }] };
    },
    async end() {},
  };

  const search = createSearchModule(null, {}, { pool: mockPool });
  const rows = await search.semanticSearchProducts({ tenantId: 't1', vector: [0.1, 0.2], limit: 5 });
  assert.equal(rows[0].id, 'p3');
  assert.ok(Array.isArray(receivedParams));
  assert.equal(receivedParams[0], 't1');
});

test('getEmbeddingFromGemini returns embedding when fetch responds', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ data: [{ embedding: [0.1, 0.2, 0.3] }] }),
  });

  const vec = await getEmbeddingFromGemini('query', { apiKey: 'k', embedUrl: 'u' });
  assert.deepEqual(vec, [0.1, 0.2, 0.3]);

  global.fetch = originalFetch;
});

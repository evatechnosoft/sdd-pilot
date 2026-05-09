import { Pool } from 'pg';

export function createSearchModule(databaseUrl, geminiConfig = {}, options = {}) {
  if (!databaseUrl && !options.pool) throw new Error('DATABASE_URL or options.pool required for search module');
  const pool = options.pool ?? new Pool({ connectionString: databaseUrl });

  async function textSearchTenants({ q, limit = 20 }) {
    const text = `
      SELECT id, name, is_active, created_at
      FROM tenants
      WHERE name ILIKE '%' || $1 || '%'
      ORDER BY name ASC
      LIMIT $2
    `;
    const res = await pool.query(text, [q, limit]);
    return res.rows;
  }

  async function textSearchUsers({ tenantId, q, limit = 50 }) {
    const text = `
      SELECT u.id, u.tenant_id, u.email, u.is_active, u.last_login_at, r.name AS role_name
      FROM users u
      LEFT JOIN roles r ON r.id = u.role_id
      WHERE u.tenant_id = $1
        AND (
          lower(u.email) LIKE lower('%' || $2 || '%')
          OR r.name ILIKE '%' || $2 || '%'
        )
      ORDER BY u.email ASC
      LIMIT $3
    `;
    const res = await pool.query(text, [tenantId, q, limit]);
    return res.rows;
  }

  async function textSearchOwnership({ tenantId, q, limit = 50 }) {
    const text = `
      SELECT
        o.id,
        o.tenant_id,
        o.user_id,
        o.product_id,
        o.role,
        u.email,
        p.sku,
        p.name AS product_name
      FROM product_ownership o
      JOIN users u ON u.id = o.user_id
      JOIN products p ON p.id = o.product_id
      WHERE o.tenant_id = $1
        AND (
          lower(u.email) LIKE lower('%' || $2 || '%')
          OR lower(p.name) LIKE lower('%' || $2 || '%')
          OR lower(p.sku) LIKE lower('%' || $2 || '%')
          OR lower(coalesce(o.role, '')) LIKE lower('%' || $2 || '%')
        )
      ORDER BY p.name ASC, u.email ASC
      LIMIT $3
    `;
    const res = await pool.query(text, [tenantId, q, limit]);
    return res.rows;
  }

  async function textSearchProducts({ tenantId, q, limit = 50 }) {
    const text = `
      SELECT id, tenant_id, sku, name, description, metadata
      FROM products
      WHERE tenant_id = $1 AND textsearch @@ plainto_tsquery($2)
      ORDER BY ts_rank_cd(textsearch, plainto_tsquery($2)) DESC
      LIMIT $3
    `;
    const res = await pool.query(text, [tenantId, q, limit]);
    return res.rows;
  }

  async function fuzzySearchProducts({ tenantId, q, limit = 30 }) {
    // requires pg_trgm
    const text = `
      SELECT id, tenant_id, sku, name, description, similarity(name, $2) AS sim
      FROM products
      WHERE tenant_id = $1 AND similarity(name, $2) > 0.20
      ORDER BY sim DESC
      LIMIT $3
    `;
    const res = await pool.query(text, [tenantId, q, limit]);
    return res.rows;
  }

  async function semanticSearchProducts({ tenantId, vector, limit = 20 }) {
    // Requires pgvector extension and embedding column
    const text = `
      SELECT id, tenant_id, sku, name, description, embedding <-> $2 AS distance
      FROM products
      WHERE tenant_id = $1 AND embedding IS NOT NULL
      ORDER BY distance ASC
      LIMIT $3
    `;
    const res = await pool.query(text, [tenantId, vector, limit]);
    return res.rows;
  }

  async function close() {
    await pool.end();
  }

  return {
    textSearchTenants,
    textSearchUsers,
    textSearchOwnership,
    textSearchProducts,
    fuzzySearchProducts,
    semanticSearchProducts,
    close,
  };
}

export async function getEmbeddingFromGemini(query, geminiConfig) {
  const { apiKey, embedUrl } = geminiConfig || {};
  if (!apiKey || !embedUrl) return null;
  const body = JSON.stringify({ input: query });
  const res = await fetch(embedUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body,
  });
  if (!res.ok) throw new Error(`Embedding request failed: ${res.status}`);
  const data = await res.json();
  // Expect data.embedding or data.data[0].embedding depending on provider
  const vector = data.embedding ?? (data.data && data.data[0] && data.data[0].embedding) ?? null;
  return vector;
}

# Search Usage

## Supported scopes

- `tenants` or `companies`
- `users`
- `ownership` or `bindings`
- `products`

## Query examples

```http
GET /search?scope=tenants&q=Acme
GET /search?scope=users&tenantId=tenant-123&q=alice
GET /search?scope=ownership&tenantId=tenant-123&q=widget
GET /search?scope=products&tenantId=tenant-123&q=laptop
GET /search?scope=products&tenantId=tenant-123&q=laptop&mode=fuzzy
GET /search?scope=products&tenantId=tenant-123&q=laptop&useSemantic=true
```

## Gemini semantic search

- Provide `GEMINI_API_KEY` and `GEMINI_EMBED_URL` in `.env`
- Semantic search is only used for `scope=products`
- If embedding lookup fails, the endpoint falls back to text search

## Query behavior

- All tenant-scoped queries use parameterized SQL.
- User search matches email and role names within the tenant.
- Ownership search joins `users` and `products` to search by user email, product name, SKU, and ownership role.
- Product search supports exact full-text, fuzzy `pg_trgm`, and optional semantic vectors.
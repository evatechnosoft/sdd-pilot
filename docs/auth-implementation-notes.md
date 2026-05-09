# Auth Implementation Notes (T4-T12)

## Implemented Scope

- T4: Email/password register and login endpoints.
- T5: JWT access token issuance and refresh token rotation with hashed storage.
- T6: Password reset request/confirm with single-use tokens and refresh token invalidation.
- T7: Optional Google OAuth login endpoint.
- T8: Login and reset endpoint rate limiting plus lockout on repeated failed logins.
- T9: Admin revoke endpoint for bulk refresh-token revocation.
- T10: Auth metrics and audit-log write calls.
- T11: Unit and integration tests.
- T12: Environment contract + implementation notes.

## API Endpoints

- `POST /register`
  - Body: `tenantId`, `email`, `password`, optional `role`
- `POST /login`
  - Body: `tenantId`, `email`, `password`
- `POST /token/refresh`
  - Body: `refreshToken`
- `POST /password-reset/request`
  - Body: `tenantId`, `email`
- `POST /password-reset/confirm`
  - Body: `token`, `newPassword`
- `POST /oauth/google`
  - Body: `tenantId`, `idToken`
- `POST /admin/revoke`
  - Body: `tenantId`, `userId`, optional `reason`
  - Header when configured: `x-admin-api-key`
- `GET /metrics`
  - Returns Prometheus-style counters when enabled.

## Migration Notes

- Migration file: `migrations/0001_create_auth_tables.sql`
- Rollback file: `migrations/0001_create_auth_tables.down.sql`
- Includes hardening additions:
  - role seeding (`tenant_admin`, `member`)
  - unique token hashes for refresh/reset tokens
  - lockout/account state fields
  - refresh rotation linkage (`parent_token_id`)
  - audit indexes and metadata fields
- Validation script: `node scripts/validate-auth-migration.mjs`

## Verification Commands

- `npm run validate:migration`
- `npm test`
- `npm run test:coverage`

## Operational Notes

- `JWT_PUBLIC_JWK_PATH` expects a JSON document with `keys[0].kid` and `keys[0].pem`.
- `GOOGLE_CLIENT_ID` empty means `/oauth/google` will return a controlled auth error.
- Keep `.env` and key material out of git.

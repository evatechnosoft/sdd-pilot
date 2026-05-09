## System Design — User Authentication

Summary

Stateless auth APIs issuing RS256-signed JWT access tokens and opaque refresh tokens stored hashed in DB. Passwords hashed with Argon2id. Multi-tenant `tenant_id` on `users` table. SMTP worker for sending reset emails.

Key Artifacts

- DB tables: `tenants`, `users`, `roles`, `refresh_tokens`, `password_reset_tokens`, `audit_logs`.
- Endpoints: `/register`, `/login`, `/token/refresh`, `/password-reset/request`, `/password-reset/confirm`, `/admin/revoke`.
- Secrets: `JWT_PRIVATE_KEY`, `JWT_PUBLIC_JWK`, `SMTP_*`, `DB_URL`.

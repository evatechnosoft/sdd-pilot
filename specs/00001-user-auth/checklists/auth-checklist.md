---
title: Auth Security & Quality Checklist
id: 00001-checklist
status: Draft
owner: qa/security
created: 2026-05-09
---

# Auth Checklist

- [x] Password hashing uses Argon2id or bcrypt with production-strength params.
- [x] JWT keys stored in secrets manager; JWKS endpoint exists if RS256 is used.
- [x] Refresh tokens stored hashed and rotation implemented.
- [x] Password reset tokens single-use, expire within 1 hour, and are invalidated on use.
- [x] Rate limiting in place for login and reset endpoints.
- [x] Lockout policy applied after configurable failed attempts.
- [x] Tests: unit + integration for register/login/refresh/reset.
- [x] DB migrations tested and reversible.
- [x] Audit logs for auth events are recorded.

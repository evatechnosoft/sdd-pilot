---
title: Auth Security & Quality Checklist
id: 00001-checklist
status: Draft
owner: qa/security
created: 2026-05-09
---

# Auth Checklist

- [ ] Password hashing uses Argon2id or bcrypt with production-strength params.
- [ ] JWT keys stored in secrets manager; JWKS endpoint exists if RS256 is used.
- [ ] Refresh tokens stored hashed and rotation implemented.
- [ ] Password reset tokens single-use, expire within 1 hour, and are invalidated on use.
- [ ] Rate limiting in place for login and reset endpoints.
- [ ] Lockout policy applied after configurable failed attempts.
- [ ] Tests: unit + integration for register/login/refresh/reset.
- [ ] DB migrations tested and reversible.
- [ ] Audit logs for auth events are recorded.

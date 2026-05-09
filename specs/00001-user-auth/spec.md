---
title: User Authentication (00001)
id: 00001-user-auth
status: Draft
owner: backend
created: 2026-05-09
---

Overview

Build user authentication with email/password: registration, login, password reset, refresh tokens, and basic admin roles. See `plan.md` and `tasks.md` for details.

MVP Acceptance Criteria

- Users can register with email/password under a tenant.
- Users can login and receive an access JWT + refresh token.
- Password reset via email works (single-use token).
- Refresh token rotation is implemented.

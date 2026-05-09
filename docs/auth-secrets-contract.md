# Auth Environment and Secrets Contract

This document defines runtime configuration for the auth feature.

## Required Runtime Variables

- `DATABASE_URL`: PostgreSQL DSN used by auth repositories.
- `JWT_PRIVATE_KEY_PATH`: PEM file path used for signing access tokens.
- `JWT_PUBLIC_JWK_PATH`: JWKS JSON file used for verification and publication.
- `JWT_ISSUER`: JWT `iss` claim.
- `JWT_AUDIENCE`: JWT `aud` claim.
- `JWT_ACCESS_EXPIRES`: Access token TTL (for example `15m`).
- `JWT_REFRESH_EXPIRES`: Refresh token TTL (for example `30d`).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Password reset mail delivery.

## Security-Control Variables

- `LOGIN_RATE_LIMIT_WINDOW_MS`: Window length for login throttling.
- `LOGIN_RATE_LIMIT_MAX`: Maximum login attempts in the window per IP+email key.
- `RESET_RATE_LIMIT_WINDOW_MS`: Window length for reset-request throttling.
- `RESET_RATE_LIMIT_MAX`: Maximum reset attempts in the window per IP+email key.
- `AUTH_LOCKOUT_THRESHOLD`: Failed login threshold before lockout.
- `AUTH_LOCKOUT_MINUTES`: Lockout period after threshold is hit.
- `PASSWORD_RESET_EXPIRES_MINUTES`: Password reset token expiration.
- `REFRESH_TOKEN_BYTES`: Random bytes for refresh token generation.
- `RESET_TOKEN_BYTES`: Random bytes for reset token generation.

## Optional Variables

- `GOOGLE_CLIENT_ID`: Enables Google OAuth token verification when set.
- `ENABLE_AUTH_METRICS`: Enables auth metrics endpoint and counters.
- `ADMIN_API_KEY`: Protects admin revoke endpoint when set.

## Secret Management Rules

- Never commit private keys, SMTP passwords, or active `.env` files.
- Keep key material in `secrets/` locally and in a secret manager in CI/CD.
- Rotate JWT keypairs and SMTP credentials on a defined cadence.
- When rotating signing keys, publish both old and new public keys during overlap.

-- 0001_create_auth_tables.sql
-- Creates tenants, roles, users, refresh_tokens, password_reset_tokens, audit_logs

BEGIN TRANSACTION;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role_id UUID REFERENCES roles(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  failed_login_count INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMP WITH TIME ZONE NULL,
  last_login_at TIMESTAMP WITH TIME ZONE NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  CONSTRAINT users_email_format_chk CHECK (position('@' in email) > 1),
  CONSTRAINT users_failed_login_count_chk CHECK (failed_login_count >= 0),
  UNIQUE (tenant_id, lower(email))
);

CREATE INDEX idx_users_tenant_email ON users (tenant_id, lower(email));
CREATE INDEX idx_users_active ON users (is_active);

CREATE TRIGGER trg_users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  parent_token_id UUID NULL REFERENCES refresh_tokens(id) ON DELETE SET NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_at TIMESTAMP WITH TIME ZONE NULL,
  revoked_reason TEXT NULL,
  issued_ip TEXT NULL,
  issued_user_agent TEXT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  CONSTRAINT refresh_tokens_expires_after_created_chk CHECK (expires_at > created_at),
  CONSTRAINT refresh_tokens_revocation_consistency_chk CHECK (
    (revoked = FALSE AND revoked_at IS NULL) OR
    (revoked = TRUE AND revoked_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX ux_refresh_tokens_token_hash ON refresh_tokens (token_hash);
CREATE INDEX idx_refresh_tokens_user_active ON refresh_tokens (user_id, revoked, expires_at);

CREATE TABLE password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used_at TIMESTAMP WITH TIME ZONE NULL,
  requested_ip TEXT NULL,
  CONSTRAINT password_reset_tokens_expiry_chk CHECK (expires_at > created_at),
  CONSTRAINT password_reset_tokens_used_consistency_chk CHECK (
    (used = FALSE AND used_at IS NULL) OR
    (used = TRUE AND used_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX ux_password_reset_tokens_token_hash ON password_reset_tokens (token_hash);
CREATE INDEX idx_password_reset_tokens_user_active ON password_reset_tokens (user_id, used, expires_at);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NULL REFERENCES tenants(id) ON DELETE SET NULL,
  user_id UUID NULL REFERENCES users(id),
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success',
  ip_address TEXT,
  user_agent TEXT,
  request_id TEXT NULL,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX idx_audit_logs_event_type ON audit_logs (event_type);
CREATE INDEX idx_audit_logs_tenant_user ON audit_logs (tenant_id, user_id);

INSERT INTO roles (name) VALUES ('tenant_admin'), ('member')
ON CONFLICT (name) DO NOTHING;

COMMIT;

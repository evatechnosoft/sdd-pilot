-- 0001_create_auth_tables.down.sql
-- Reverts migration 0001_create_auth_tables.sql

BEGIN TRANSACTION;

DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS password_reset_tokens;
DROP TABLE IF EXISTS refresh_tokens;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS tenants;

DROP FUNCTION IF EXISTS set_updated_at;

COMMIT;

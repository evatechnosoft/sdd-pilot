#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";

const migrationPath = path.resolve("migrations", "0001_create_auth_tables.sql");
const sql = await readFile(migrationPath, "utf8");

const checks = [
  ["transaction wrapper", /BEGIN TRANSACTION;[\s\S]*COMMIT;/i],
  ["tenants table", /CREATE TABLE tenants\s*\(/i],
  ["roles table", /CREATE TABLE roles\s*\(/i],
  ["users table", /CREATE TABLE users\s*\(/i],
  ["refresh tokens table", /CREATE TABLE refresh_tokens\s*\(/i],
  ["password reset tokens table", /CREATE TABLE password_reset_tokens\s*\(/i],
  ["audit logs table", /CREATE TABLE audit_logs\s*\(/i],
  ["users email uniqueness", /UNIQUE \(tenant_id, lower\(email\)\)/i],
  ["refresh token hash unique index", /CREATE UNIQUE INDEX ux_refresh_tokens_token_hash/i],
  ["password reset hash unique index", /CREATE UNIQUE INDEX ux_password_reset_tokens_token_hash/i],
  ["audit index", /CREATE INDEX idx_audit_logs_created_at/i],
  ["seed roles", /INSERT INTO roles \(name\) VALUES \('tenant_admin'\), \('member'\)/i],
];

const failures = checks.filter(([, pattern]) => !pattern.test(sql)).map(([name]) => name);

if (failures.length > 0) {
  console.error("Migration validation failed:");
  for (const failure of failures) {
    console.error(`- Missing: ${failure}`);
  }
  process.exit(1);
}

console.log("Migration validation passed for migrations/0001_create_auth_tables.sql");

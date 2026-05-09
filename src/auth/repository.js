import { Pool } from "pg";

function normalizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role_name ?? "member",
    isActive: row.is_active,
    failedLoginCount: row.failed_login_count,
    lockedUntil: row.locked_until,
  };
}

export function createPostgresAuthRepository(databaseUrl) {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  const pool = new Pool({ connectionString: databaseUrl });

  return {
    async createUser({ tenantId, email, passwordHash, role = "member" }) {
      const roleRow = await pool.query("SELECT id FROM roles WHERE name = $1", [role]);
      const roleId = roleRow.rows[0]?.id ?? null;
      const result = await pool.query(
        `
        INSERT INTO users (tenant_id, email, password_hash, role_id)
        VALUES ($1, lower($2), $3, $4)
        RETURNING id, tenant_id, email, password_hash, is_active, failed_login_count, locked_until
      `,
        [tenantId, email, passwordHash, roleId],
      );
      const user = normalizeUser(result.rows[0]);
      user.role = role;
      return user;
    },

    async findUserByEmail({ tenantId, email }) {
      const result = await pool.query(
        `
        SELECT u.id, u.tenant_id, u.email, u.password_hash, u.is_active,
               u.failed_login_count, u.locked_until, r.name AS role_name
        FROM users u
        LEFT JOIN roles r ON r.id = u.role_id
        WHERE u.tenant_id = $1 AND lower(u.email) = lower($2)
      `,
        [tenantId, email],
      );
      return normalizeUser(result.rows[0]);
    },

    async incrementFailedLogin({ userId, lockoutThreshold, lockoutMinutes }) {
      const result = await pool.query(
        `
        UPDATE users
        SET
          failed_login_count = failed_login_count + 1,
          locked_until = CASE
            WHEN failed_login_count + 1 >= $2 THEN now() + ($3 || ' minutes')::interval
            ELSE locked_until
          END
        WHERE id = $1
        RETURNING failed_login_count, locked_until
      `,
        [userId, lockoutThreshold, lockoutMinutes],
      );
      return result.rows[0];
    },

    async resetFailedLogin({ userId }) {
      await pool.query(
        `UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now() WHERE id = $1`,
        [userId],
      );
    },

    async updatePassword({ userId, passwordHash }) {
      await pool.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [userId, passwordHash]);
    },

    async createRefreshToken({ userId, tokenHash, expiresAt, parentTokenId = null, issuedIp = null, issuedUserAgent = null }) {
      const result = await pool.query(
        `
        INSERT INTO refresh_tokens (user_id, token_hash, expires_at, parent_token_id, issued_ip, issued_user_agent)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, user_id, token_hash, revoked, expires_at
      `,
        [userId, tokenHash, expiresAt, parentTokenId, issuedIp, issuedUserAgent],
      );
      return result.rows[0];
    },

    async findRefreshTokenByHash({ tokenHash }) {
      const result = await pool.query(
        `
        SELECT rt.id, rt.user_id, rt.token_hash, rt.revoked, rt.expires_at,
               u.id AS user_id_full, u.tenant_id, u.email, u.password_hash,
               u.is_active, u.failed_login_count, u.locked_until, r.name AS role_name
        FROM refresh_tokens rt
        JOIN users u ON u.id = rt.user_id
        LEFT JOIN roles r ON r.id = u.role_id
        WHERE rt.token_hash = $1
      `,
        [tokenHash],
      );
      if (!result.rows[0]) return null;
      return {
        id: result.rows[0].id,
        userId: result.rows[0].user_id,
        tokenHash: result.rows[0].token_hash,
        revoked: result.rows[0].revoked,
        expiresAt: result.rows[0].expires_at,
        user: normalizeUser(result.rows[0]),
      };
    },

    async revokeRefreshToken({ tokenId, reason }) {
      await pool.query(
        `UPDATE refresh_tokens SET revoked = TRUE, revoked_at = now(), revoked_reason = $2 WHERE id = $1`,
        [tokenId, reason],
      );
    },

    async revokeAllUserRefreshTokens({ userId, reason }) {
      const result = await pool.query(
        `
        UPDATE refresh_tokens
        SET revoked = TRUE, revoked_at = now(), revoked_reason = $2
        WHERE user_id = $1 AND revoked = FALSE
      `,
        [userId, reason],
      );
      return result.rowCount;
    },

    async createPasswordResetToken({ userId, tokenHash, expiresAt, requestedIp }) {
      const result = await pool.query(
        `
        INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, requested_ip)
        VALUES ($1, $2, $3, $4)
        RETURNING id, user_id, token_hash, used, expires_at
      `,
        [userId, tokenHash, expiresAt, requestedIp],
      );
      return result.rows[0];
    },

    async findPasswordResetTokenByHash({ tokenHash }) {
      const result = await pool.query(
        `
        SELECT prt.id, prt.user_id, prt.token_hash, prt.used, prt.expires_at,
               u.id AS user_id_full, u.tenant_id, u.email, u.password_hash,
               u.is_active, u.failed_login_count, u.locked_until, r.name AS role_name
        FROM password_reset_tokens prt
        JOIN users u ON u.id = prt.user_id
        LEFT JOIN roles r ON r.id = u.role_id
        WHERE prt.token_hash = $1
      `,
        [tokenHash],
      );
      if (!result.rows[0]) return null;
      return {
        id: result.rows[0].id,
        userId: result.rows[0].user_id,
        tokenHash: result.rows[0].token_hash,
        used: result.rows[0].used,
        expiresAt: result.rows[0].expires_at,
        user: normalizeUser(result.rows[0]),
      };
    },

    async markPasswordResetUsed({ tokenId }) {
      await pool.query(`UPDATE password_reset_tokens SET used = TRUE, used_at = now() WHERE id = $1`, [tokenId]);
    },

    async createAuditLog({ tenantId = null, userId = null, eventType, status = "success", ipAddress = null, userAgent = null, requestId = null, meta = {} }) {
      await pool.query(
        `
        INSERT INTO audit_logs (tenant_id, user_id, event_type, status, ip_address, user_agent, request_id, meta)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
      `,
        [tenantId, userId, eventType, status, ipAddress, userAgent, requestId, JSON.stringify(meta)],
      );
    },

    async close() {
      await pool.end();
    },
  };
}

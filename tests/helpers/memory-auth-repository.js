import { randomUUID } from "node:crypto";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createMemoryAuthRepository() {
  const users = [];
  const refreshTokens = [];
  const resetTokens = [];
  const auditLogs = [];

  return {
    async createUser({ tenantId, email, passwordHash, role = "member" }) {
      const user = {
        id: randomUUID(),
        tenantId,
        email: email.toLowerCase(),
        passwordHash,
        role,
        isActive: true,
        failedLoginCount: 0,
        lockedUntil: null,
      };
      users.push(user);
      return clone(user);
    },

    async findUserByEmail({ tenantId, email }) {
      const found = users.find((u) => u.tenantId === tenantId && u.email === email.toLowerCase());
      return found ? clone(found) : null;
    },

    async incrementFailedLogin({ userId, lockoutThreshold, lockoutMinutes }) {
      const user = users.find((u) => u.id === userId);
      user.failedLoginCount += 1;
      if (user.failedLoginCount >= lockoutThreshold) {
        user.lockedUntil = new Date(Date.now() + lockoutMinutes * 60 * 1000).toISOString();
      }
      return { failed_login_count: user.failedLoginCount, locked_until: user.lockedUntil };
    },

    async resetFailedLogin({ userId }) {
      const user = users.find((u) => u.id === userId);
      user.failedLoginCount = 0;
      user.lockedUntil = null;
    },

    async updatePassword({ userId, passwordHash }) {
      const user = users.find((u) => u.id === userId);
      user.passwordHash = passwordHash;
    },

    async createRefreshToken({ userId, tokenHash, expiresAt, parentTokenId = null }) {
      const row = {
        id: randomUUID(),
        userId,
        tokenHash,
        expiresAt: expiresAt.toISOString(),
        revoked: false,
        parentTokenId,
      };
      refreshTokens.push(row);
      return clone(row);
    },

    async findRefreshTokenByHash({ tokenHash }) {
      const token = refreshTokens.find((item) => item.tokenHash === tokenHash);
      if (!token) return null;
      const user = users.find((u) => u.id === token.userId);
      return {
        id: token.id,
        userId: token.userId,
        tokenHash: token.tokenHash,
        revoked: token.revoked,
        expiresAt: token.expiresAt,
        user: clone(user),
      };
    },

    async revokeRefreshToken({ tokenId }) {
      const token = refreshTokens.find((item) => item.id === tokenId);
      if (token) token.revoked = true;
    },

    async revokeAllUserRefreshTokens({ userId }) {
      let count = 0;
      for (const token of refreshTokens) {
        if (token.userId === userId && !token.revoked) {
          token.revoked = true;
          count += 1;
        }
      }
      return count;
    },

    async createPasswordResetToken({ userId, tokenHash, expiresAt }) {
      const row = {
        id: randomUUID(),
        userId,
        tokenHash,
        used: false,
        expiresAt: expiresAt.toISOString(),
      };
      resetTokens.push(row);
      return clone(row);
    },

    async findPasswordResetTokenByHash({ tokenHash }) {
      const token = resetTokens.find((item) => item.tokenHash === tokenHash);
      if (!token) return null;
      const user = users.find((u) => u.id === token.userId);
      return {
        id: token.id,
        userId: token.userId,
        tokenHash: token.tokenHash,
        used: token.used,
        expiresAt: token.expiresAt,
        user: clone(user),
      };
    },

    async markPasswordResetUsed({ tokenId }) {
      const token = resetTokens.find((item) => item.id === tokenId);
      token.used = true;
    },

    async createAuditLog(entry) {
      auditLogs.push(clone(entry));
    },

    async close() {
      return undefined;
    },

    // Test-only inspection helpers.
    _dump() {
      return {
        users: clone(users),
        refreshTokens: clone(refreshTokens),
        resetTokens: clone(resetTokens),
        auditLogs: clone(auditLogs),
      };
    },
  };
}

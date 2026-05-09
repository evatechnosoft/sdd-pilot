import { hashPassword, verifyPassword } from "./password.js";

class AuthError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function createAuthService({
  repository,
  tokenService,
  mailer,
  metrics,
  config,
  googleVerifier,
}) {
  async function issueSession(user, requestMeta, parentTokenId = null) {
    const now = new Date();
    const accessToken = await tokenService.createAccessToken({
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
    });

    const rawRefreshToken = tokenService.createOpaqueToken(config.refreshTokenBytes);
    const refreshTokenHash = tokenService.hashToken(rawRefreshToken);
    const refreshToken = await repository.createRefreshToken({
      userId: user.id,
      tokenHash: refreshTokenHash,
      expiresAt: tokenService.refreshExpiryDate(now),
      parentTokenId,
      issuedIp: requestMeta.ip,
      issuedUserAgent: requestMeta.userAgent,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshTokenId: refreshToken.id,
      accessTokenType: "Bearer",
      user: {
        id: user.id,
        tenantId: user.tenantId,
        email: user.email,
        role: user.role,
      },
    };
  }

  async function register({ tenantId, email, password, role = "member", requestMeta = {} }) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!tenantId || !normalizedEmail || !password) {
      throw new AuthError("VALIDATION_ERROR", "tenantId, email and password are required");
    }
    if (password.length < 8) {
      throw new AuthError("WEAK_PASSWORD", "Password must be at least 8 characters", 422);
    }

    const existing = await repository.findUserByEmail({ tenantId, email: normalizedEmail });
    if (existing) {
      throw new AuthError("EMAIL_EXISTS", "A user with this email already exists", 409);
    }

    const passwordHash = await hashPassword(password);
    const created = await repository.createUser({
      tenantId,
      email: normalizedEmail,
      passwordHash,
      role,
    });

    await repository.createAuditLog({
      tenantId,
      userId: created.id,
      eventType: "auth.register",
      ipAddress: requestMeta.ip,
      userAgent: requestMeta.userAgent,
    });
    metrics.increment("auth_register_total", { outcome: "success" });

    return {
      id: created.id,
      tenantId: created.tenantId,
      email: created.email,
      role: created.role,
    };
  }

  async function login({ tenantId, email, password, requestMeta = {} }) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await repository.findUserByEmail({ tenantId, email: normalizedEmail });

    if (!user || !user.isActive) {
      metrics.increment("auth_login_total", { outcome: "not_found" });
      throw new AuthError("INVALID_CREDENTIALS", "Invalid credentials", 401);
    }

    if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      metrics.increment("auth_login_total", { outcome: "locked" });
      throw new AuthError("ACCOUNT_LOCKED", "Account is temporarily locked", 423);
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
      await repository.incrementFailedLogin({
        userId: user.id,
        lockoutThreshold: config.authLockoutThreshold,
        lockoutMinutes: config.authLockoutMinutes,
      });
      await repository.createAuditLog({
        tenantId,
        userId: user.id,
        eventType: "auth.login",
        status: "failed",
        ipAddress: requestMeta.ip,
        userAgent: requestMeta.userAgent,
      });
      metrics.increment("auth_login_total", { outcome: "invalid_password" });
      throw new AuthError("INVALID_CREDENTIALS", "Invalid credentials", 401);
    }

    await repository.resetFailedLogin({ userId: user.id });

    const session = await issueSession(user, requestMeta);

    await repository.createAuditLog({
      tenantId,
      userId: user.id,
      eventType: "auth.login",
      status: "success",
      ipAddress: requestMeta.ip,
      userAgent: requestMeta.userAgent,
    });

    metrics.increment("auth_login_total", { outcome: "success" });
    return session;
  }

  async function refresh({ refreshToken, requestMeta = {} }) {
    const tokenHash = tokenService.hashToken(refreshToken);
    const record = await repository.findRefreshTokenByHash({ tokenHash });

    if (!record || record.revoked || new Date(record.expiresAt) <= new Date()) {
      metrics.increment("auth_refresh_total", { outcome: "invalid" });
      throw new AuthError("INVALID_REFRESH_TOKEN", "Refresh token is invalid", 401);
    }

    await repository.revokeRefreshToken({ tokenId: record.id, reason: "rotation" });
    const session = await issueSession(record.user, requestMeta, record.id);

    await repository.createAuditLog({
      tenantId: record.user.tenantId,
      userId: record.user.id,
      eventType: "auth.refresh",
      status: "success",
      ipAddress: requestMeta.ip,
      userAgent: requestMeta.userAgent,
    });

    metrics.increment("auth_refresh_total", { outcome: "success" });
    return session;
  }

  async function requestPasswordReset({ tenantId, email, requestMeta = {} }) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await repository.findUserByEmail({ tenantId, email: normalizedEmail });

    // Avoid user enumeration: always return accepted response.
    if (!user) {
      metrics.increment("auth_password_reset_request_total", { outcome: "no_user" });
      return { accepted: true };
    }

    const resetToken = tokenService.createOpaqueToken(config.resetTokenBytes);
    const tokenHash = tokenService.hashToken(resetToken);
    await repository.createPasswordResetToken({
      userId: user.id,
      tokenHash,
      expiresAt: tokenService.resetExpiryDate(new Date()),
      requestedIp: requestMeta.ip,
    });

    await mailer.sendPasswordResetEmail({
      email: user.email,
      resetToken,
      tenantId,
    });

    await repository.createAuditLog({
      tenantId,
      userId: user.id,
      eventType: "auth.password_reset.request",
      status: "success",
      ipAddress: requestMeta.ip,
      userAgent: requestMeta.userAgent,
    });

    metrics.increment("auth_password_reset_request_total", { outcome: "success" });
    return { accepted: true };
  }

  async function confirmPasswordReset({ token, newPassword, requestMeta = {} }) {
    if (!token || !newPassword || newPassword.length < 8) {
      throw new AuthError("VALIDATION_ERROR", "Valid token and password are required", 422);
    }

    const tokenHash = tokenService.hashToken(token);
    const record = await repository.findPasswordResetTokenByHash({ tokenHash });

    if (!record || record.used || new Date(record.expiresAt) <= new Date()) {
      metrics.increment("auth_password_reset_confirm_total", { outcome: "invalid" });
      throw new AuthError("INVALID_RESET_TOKEN", "Password reset token is invalid", 400);
    }

    const passwordHash = await hashPassword(newPassword);
    await repository.updatePassword({ userId: record.user.id, passwordHash });
    await repository.markPasswordResetUsed({ tokenId: record.id });
    await repository.revokeAllUserRefreshTokens({ userId: record.user.id, reason: "password_reset" });

    await repository.createAuditLog({
      tenantId: record.user.tenantId,
      userId: record.user.id,
      eventType: "auth.password_reset.confirm",
      status: "success",
      ipAddress: requestMeta.ip,
      userAgent: requestMeta.userAgent,
    });

    metrics.increment("auth_password_reset_confirm_total", { outcome: "success" });
    return { updated: true };
  }

  async function loginWithGoogle({ tenantId, idToken, requestMeta = {} }) {
    let payload;
    try {
      payload = await googleVerifier.verify(idToken);
    } catch (error) {
      if (error?.message === "GOOGLE_OAUTH_DISABLED") {
        throw new AuthError("OAUTH_DISABLED", "Google OAuth is not configured", 503);
      }
      if (error?.message === "GOOGLE_EMAIL_MISSING") {
        throw new AuthError("OAUTH_ID_TOKEN_INVALID", "Google token payload is invalid", 401);
      }
      throw error;
    }

    let user = await repository.findUserByEmail({ tenantId, email: payload.email });

    if (!user) {
      const randomPassword = tokenService.createOpaqueToken(24);
      user = await repository.createUser({
        tenantId,
        email: payload.email,
        passwordHash: await hashPassword(randomPassword),
        role: "member",
      });
      await repository.createAuditLog({
        tenantId,
        userId: user.id,
        eventType: "auth.oauth.google.auto_register",
        status: "success",
        ipAddress: requestMeta.ip,
        userAgent: requestMeta.userAgent,
      });
    }

    const session = await issueSession(user, requestMeta);
    await repository.createAuditLog({
      tenantId,
      userId: user.id,
      eventType: "auth.oauth.google.login",
      status: "success",
      ipAddress: requestMeta.ip,
      userAgent: requestMeta.userAgent,
    });

    metrics.increment("auth_oauth_google_total", { outcome: "success" });
    return session;
  }

  async function adminRevoke({ tenantId, userId, reason, requestMeta = {} }) {
    const revokedCount = await repository.revokeAllUserRefreshTokens({
      userId,
      reason: reason ?? "admin_revoke",
    });

    await repository.createAuditLog({
      tenantId,
      userId,
      eventType: "auth.admin.revoke",
      status: "success",
      ipAddress: requestMeta.ip,
      userAgent: requestMeta.userAgent,
      meta: { revokedCount, reason: reason ?? "admin_revoke" },
    });

    metrics.increment("auth_admin_revoke_total", { outcome: "success" });
    return { revokedCount };
  }

  return {
    register,
    login,
    refresh,
    requestPasswordReset,
    confirmPasswordReset,
    loginWithGoogle,
    adminRevoke,
    AuthError,
  };
}

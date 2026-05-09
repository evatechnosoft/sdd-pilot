import test from "node:test";
import assert from "node:assert/strict";

import { createAuthMetrics } from "../src/auth/metrics.js";
import { createNoopMailer } from "../src/auth/mailer.js";
import { createGoogleVerifier } from "../src/auth/oauth.js";
import { createAuthService } from "../src/auth/service.js";
import { createTestTokenService } from "../src/auth/tokens.js";
import { createMemoryAuthRepository } from "./helpers/memory-auth-repository.js";

function baseConfig() {
  return {
    authLockoutThreshold: 3,
    authLockoutMinutes: 10,
    refreshTokenBytes: 24,
    resetTokenBytes: 16,
    passwordResetExpiresMinutes: 60,
  };
}

test("register + login + refresh rotation flow", async () => {
  const repository = createMemoryAuthRepository();
  const metrics = createAuthMetrics();
  const service = createAuthService({
    repository,
    tokenService: createTestTokenService(),
    mailer: createNoopMailer(),
    metrics,
    config: baseConfig(),
    googleVerifier: createGoogleVerifier(""),
  });

  const registered = await service.register({
    tenantId: "tenant-1",
    email: "User@Example.com",
    password: "Password123!",
  });
  assert.equal(registered.email, "user@example.com");

  const session = await service.login({
    tenantId: "tenant-1",
    email: "user@example.com",
    password: "Password123!",
  });
  assert.ok(session.accessToken);
  assert.ok(session.refreshToken);

  const rotated = await service.refresh({ refreshToken: session.refreshToken });
  assert.ok(rotated.refreshToken);
  assert.notEqual(rotated.refreshToken, session.refreshToken);

  await assert.rejects(
    () => service.refresh({ refreshToken: session.refreshToken }),
    (error) => error.code === "INVALID_REFRESH_TOKEN",
  );
});

test("password reset invalidates existing refresh tokens", async () => {
  const repository = createMemoryAuthRepository();
  const metrics = createAuthMetrics();
  const mails = [];
  const service = createAuthService({
    repository,
    tokenService: createTestTokenService(),
    mailer: {
      async sendPasswordResetEmail(payload) {
        mails.push(payload);
      },
    },
    metrics,
    config: baseConfig(),
    googleVerifier: createGoogleVerifier(""),
  });

  await service.register({
    tenantId: "tenant-2",
    email: "reset@example.com",
    password: "Password123!",
  });
  const login = await service.login({
    tenantId: "tenant-2",
    email: "reset@example.com",
    password: "Password123!",
  });

  await service.requestPasswordReset({
    tenantId: "tenant-2",
    email: "reset@example.com",
  });
  assert.equal(mails.length, 1);

  await service.confirmPasswordReset({
    token: mails[0].resetToken,
    newPassword: "NewPassword123!",
  });

  await assert.rejects(
    () => service.refresh({ refreshToken: login.refreshToken }),
    (error) => error.code === "INVALID_REFRESH_TOKEN",
  );
});

test("lockout is applied after failed threshold", async () => {
  const repository = createMemoryAuthRepository();
  const metrics = createAuthMetrics();
  const service = createAuthService({
    repository,
    tokenService: createTestTokenService(),
    mailer: createNoopMailer(),
    metrics,
    config: baseConfig(),
    googleVerifier: createGoogleVerifier(""),
  });

  await service.register({
    tenantId: "tenant-3",
    email: "lock@example.com",
    password: "Password123!",
  });

  for (let i = 0; i < 3; i += 1) {
    await assert.rejects(
      () =>
        service.login({
          tenantId: "tenant-3",
          email: "lock@example.com",
          password: "wrong",
        }),
      (error) => error.code === "INVALID_CREDENTIALS",
    );
  }

  await assert.rejects(
    () =>
      service.login({
        tenantId: "tenant-3",
        email: "lock@example.com",
        password: "Password123!",
      }),
    (error) => error.code === "ACCOUNT_LOCKED",
  );
});

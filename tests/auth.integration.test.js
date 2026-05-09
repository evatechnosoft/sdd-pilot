import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import { createAuthApp } from "../src/auth/app.js";
import { createAuthMetrics } from "../src/auth/metrics.js";
import { createGoogleVerifier } from "../src/auth/oauth.js";
import { createAuthService } from "../src/auth/service.js";
import { createTestTokenService } from "../src/auth/tokens.js";
import { createMemoryAuthRepository } from "./helpers/memory-auth-repository.js";

function createTestApp(overrides = {}) {
  const config = {
    loginRateLimitWindowMs: 60_000,
    loginRateLimitMax: 20,
    resetRateLimitWindowMs: 60_000,
    resetRateLimitMax: 10,
    enableAuthMetrics: true,
    authLockoutThreshold: 5,
    authLockoutMinutes: 15,
    refreshTokenBytes: 24,
    resetTokenBytes: 16,
    passwordResetExpiresMinutes: 60,
    ...overrides,
  };

  const metrics = createAuthMetrics();
  const tokenService = createTestTokenService();
  const mails = [];
  const authService = createAuthService({
    repository: createMemoryAuthRepository(),
    tokenService,
    mailer: {
      async sendPasswordResetEmail(payload) {
        mails.push(payload);
      },
    },
    metrics,
    config,
    googleVerifier: createGoogleVerifier(""),
  });

  return {
    app: createAuthApp({ authService, tokenService, metrics, config }),
    metrics,
    mails,
  };
}

test("register/login/refresh endpoints work", async () => {
  const { app } = createTestApp();

  const register = await request(app).post("/register").send({
    tenantId: "tenant-http",
    email: "api@example.com",
    password: "Password123!",
  });
  assert.equal(register.statusCode, 201);

  const login = await request(app).post("/login").send({
    tenantId: "tenant-http",
    email: "api@example.com",
    password: "Password123!",
  });
  assert.equal(login.statusCode, 200);
  assert.ok(login.body.accessToken);
  assert.ok(login.body.refreshToken);

  const refresh = await request(app).post("/token/refresh").send({
    refreshToken: login.body.refreshToken,
  });
  assert.equal(refresh.statusCode, 200);
  assert.ok(refresh.body.accessToken);
});

test("rate limiter returns 429 when threshold exceeded", async () => {
  const { app } = createTestApp({
    loginRateLimitMax: 1,
    loginRateLimitWindowMs: 60_000,
  });

  await request(app).post("/login").send({
    tenantId: "tenant-rate",
    email: "missing@example.com",
    password: "Password123!",
  });

  const throttled = await request(app).post("/login").send({
    tenantId: "tenant-rate",
    email: "missing@example.com",
    password: "Password123!",
  });

  assert.equal(throttled.statusCode, 429);
  assert.equal(throttled.body.error, "TOO_MANY_REQUESTS");
});

test("metrics endpoint returns auth counters", async () => {
  const { app } = createTestApp();

  await request(app).post("/register").send({
    tenantId: "tenant-metrics",
    email: "metric@example.com",
    password: "Password123!",
  });

  const metrics = await request(app).get("/metrics");
  assert.equal(metrics.statusCode, 200);
  assert.match(metrics.text, /auth_register_total/);
});

test("jwks endpoint returns key document", async () => {
  const { app } = createTestApp();
  const response = await request(app).get("/.well-known/jwks.json");

  assert.equal(response.statusCode, 200);
  assert.ok(Array.isArray(response.body.keys));
});

test("password reset request and confirm endpoints work", async () => {
  const { app, mails } = createTestApp();

  await request(app).post("/register").send({
    tenantId: "tenant-reset",
    email: "reset-http@example.com",
    password: "Password123!",
  });

  const requestResponse = await request(app).post("/password-reset/request").send({
    tenantId: "tenant-reset",
    email: "reset-http@example.com",
  });

  assert.equal(requestResponse.statusCode, 200);
  assert.equal(mails.length, 1);

  const confirmResponse = await request(app).post("/password-reset/confirm").send({
    token: mails[0].resetToken,
    newPassword: "NewPassword123!",
  });

  assert.equal(confirmResponse.statusCode, 200);
  assert.equal(confirmResponse.body.updated, true);
});

test("oauth endpoint returns explicit error when google oauth is disabled", async () => {
  const { app } = createTestApp();
  const response = await request(app).post("/oauth/google").send({
    tenantId: "tenant-oauth",
    idToken: "dummy",
  });

  assert.equal(response.statusCode, 503);
  assert.equal(response.body.error, "OAUTH_DISABLED");
});

test("admin revoke endpoint enforces API key when configured", async () => {
  const { app } = createTestApp({ adminApiKey: "admin-secret" });

  const blocked = await request(app).post("/admin/revoke").send({
    tenantId: "tenant-admin",
    userId: "user-1",
  });
  assert.equal(blocked.statusCode, 403);

  const allowed = await request(app)
    .post("/admin/revoke")
    .set("x-admin-api-key", "admin-secret")
    .send({
      tenantId: "tenant-admin",
      userId: "user-1",
      reason: "suspicious_activity",
    });
  assert.equal(allowed.statusCode, 200);
});

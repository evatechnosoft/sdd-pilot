import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { createGoogleVerifier } from "../src/auth/oauth.js";
import { createTokenService } from "../src/auth/tokens.js";

test("token service signs/verifies RS256 and exposes JWKS", async () => {
  const tempDir = await mkdtemp(path.join(tmpdir(), "sddp-auth-"));

  try {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });

    const privatePath = path.join(tempDir, "private.pem");
    const jwksPath = path.join(tempDir, "jwks.json");

    await writeFile(privatePath, privateKey, "utf8");
    await writeFile(
      jwksPath,
      JSON.stringify({
        keys: [{ kid: "test-key", pem: publicKey }],
      }),
      "utf8",
    );

    const tokenService = await createTokenService({
      jwtPrivateKeyPath: privatePath,
      jwtPublicJwkPath: jwksPath,
      jwtAccessExpires: "15m",
      jwtRefreshExpires: "30d",
      jwtIssuer: "issuer-test",
      jwtAudience: "audience-test",
      passwordResetExpiresMinutes: 60,
    });

    const access = await tokenService.createAccessToken({
      userId: "u1",
      tenantId: "t1",
      role: "member",
    });
    const verified = await tokenService.verifyAccessToken(access);

    assert.equal(verified.sub, "u1");
    assert.equal(verified.tenant_id, "t1");
    assert.equal(tokenService.jwks().keys[0].kid, "test-key");

    const refreshExpiry = tokenService.refreshExpiryDate(new Date("2026-05-09T00:00:00.000Z"));
    const resetExpiry = tokenService.resetExpiryDate(new Date("2026-05-09T00:00:00.000Z"));
    assert.equal(refreshExpiry.toISOString(), "2026-06-08T00:00:00.000Z");
    assert.equal(resetExpiry.toISOString(), "2026-05-09T01:00:00.000Z");
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test("google verifier returns controlled error when disabled", async () => {
  const verifier = createGoogleVerifier("");
  await assert.rejects(() => verifier.verify("token"), /GOOGLE_OAUTH_DISABLED/);
});

test("google verifier returns normalized email", async () => {
  const verifier = createGoogleVerifier("client-id", () => ({
    async verifyIdToken() {
      return {
        getPayload() {
          return { email: "User@Example.COM" };
        },
      };
    },
  }));

  const payload = await verifier.verify("id-token");
  assert.equal(payload.email, "user@example.com");
});

test("google verifier fails when payload has no email", async () => {
  const verifier = createGoogleVerifier("client-id", () => ({
    async verifyIdToken() {
      return {
        getPayload() {
          return {};
        },
      };
    },
  }));

  await assert.rejects(() => verifier.verify("id-token"), /GOOGLE_EMAIL_MISSING/);
});

import { randomBytes, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import jwt from "jsonwebtoken";

function toSeconds(duration) {
  const match = String(duration).match(/^(\d+)([smhd])$/i);
  if (!match) {
    throw new Error(`Invalid duration ${duration}. Expected formats like 15m or 30d.`);
  }
  const amount = Number.parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return amount * multipliers[unit];
}

function hashToken(rawToken) {
  return createHash("sha256").update(rawToken).digest("hex");
}

export async function createTokenService(config) {
  const privateKey = await readFile(config.jwtPrivateKeyPath, "utf8");
  const jwkRaw = await readFile(config.jwtPublicJwkPath, "utf8");
  const jwkDoc = JSON.parse(jwkRaw);
  const keyEntry = Array.isArray(jwkDoc.keys) ? jwkDoc.keys[0] : null;
  if (!keyEntry?.pem || !keyEntry?.kid) {
    throw new Error("JWT public JWK file must contain keys[0].pem and keys[0].kid fields");
  }

  return {
    async createAccessToken({ userId, tenantId, role }) {
      return jwt.sign(
        {
          sub: userId,
          tenant_id: tenantId,
          role,
          typ: "access",
        },
        privateKey,
        {
          algorithm: "RS256",
          expiresIn: config.jwtAccessExpires,
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
          keyid: keyEntry.kid,
        },
      );
    },

    async verifyAccessToken(token) {
      return jwt.verify(token, keyEntry.pem, {
        algorithms: ["RS256"],
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      });
    },

    createOpaqueToken(byteLength) {
      return randomBytes(byteLength).toString("hex");
    },

    hashToken,

    refreshExpiryDate(now) {
      return new Date(now.getTime() + toSeconds(config.jwtRefreshExpires) * 1000);
    },

    resetExpiryDate(now) {
      return new Date(now.getTime() + config.passwordResetExpiresMinutes * 60 * 1000);
    },

    jwks() {
      return jwkDoc;
    },
  };
}

export function createTestTokenService() {
  const secret = "test-secret";

  return {
    async createAccessToken({ userId, tenantId, role }) {
      return jwt.sign(
        { sub: userId, tenant_id: tenantId, role, typ: "access" },
        secret,
        { algorithm: "HS256", expiresIn: "15m", issuer: "test", audience: "test" },
      );
    },
    async verifyAccessToken(token) {
      return jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer: "test",
        audience: "test",
      });
    },
    createOpaqueToken(byteLength) {
      return randomBytes(byteLength).toString("hex");
    },
    hashToken,
    refreshExpiryDate(now) {
      return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    },
    resetExpiryDate(now) {
      return new Date(now.getTime() + 60 * 60 * 1000);
    },

    jwks() {
      return { keys: [{ kid: "test", kty: "oct", alg: "HS256" }] };
    },
  };
}

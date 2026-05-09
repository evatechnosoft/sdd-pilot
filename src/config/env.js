import { config as dotenvConfig } from "dotenv";

dotenvConfig();

function intEnv(name, defaultValue) {
  const raw = process.env[name];
  if (!raw) return defaultValue;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid integer env var ${name}: ${raw}`);
  }
  return parsed;
}

export function readEnv() {
  return {
    nodeEnv: process.env.NODE_ENV ?? "development",
    port: intEnv("PORT", 3000),
    databaseUrl: process.env.DATABASE_URL,
    jwtIssuer: process.env.JWT_ISSUER ?? "sdd-pilot-auth",
    jwtAudience: process.env.JWT_AUDIENCE ?? "sdd-pilot-clients",
    jwtPrivateKeyPath: process.env.JWT_PRIVATE_KEY_PATH,
    jwtPublicJwkPath: process.env.JWT_PUBLIC_JWK_PATH,
    jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES ?? "15m",
    jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES ?? "30d",
    refreshTokenBytes: intEnv("REFRESH_TOKEN_BYTES", 48),
    resetTokenBytes: intEnv("RESET_TOKEN_BYTES", 32),
    loginRateLimitWindowMs: intEnv("LOGIN_RATE_LIMIT_WINDOW_MS", 60_000),
    loginRateLimitMax: intEnv("LOGIN_RATE_LIMIT_MAX", 20),
    resetRateLimitWindowMs: intEnv("RESET_RATE_LIMIT_WINDOW_MS", 60_000),
    resetRateLimitMax: intEnv("RESET_RATE_LIMIT_MAX", 10),
    authLockoutThreshold: intEnv("AUTH_LOCKOUT_THRESHOLD", 5),
    authLockoutMinutes: intEnv("AUTH_LOCKOUT_MINUTES", 15),
    passwordResetExpiresMinutes: intEnv("PASSWORD_RESET_EXPIRES_MINUTES", 60),
    adminApiKey: process.env.ADMIN_API_KEY,
    smtpHost: process.env.SMTP_HOST,
    smtpPort: intEnv("SMTP_PORT", 587),
    smtpUser: process.env.SMTP_USER,
    smtpPass: process.env.SMTP_PASS,
    smtpFrom: process.env.SMTP_FROM,
    googleClientId: process.env.GOOGLE_CLIENT_ID,
    enableAuthMetrics: (process.env.ENABLE_AUTH_METRICS ?? "true").toLowerCase() === "true",
    // Gemini / embeddings
    geminiApiKey: process.env.GEMINI_API_KEY,
    geminiEmbedUrl: process.env.GEMINI_EMBED_URL,
    geminiEmbedDim: process.env.GEMINI_EMBED_DIM ? Number.parseInt(process.env.GEMINI_EMBED_DIM, 10) : 1536,
  };
}

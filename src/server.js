import { createNoopMailer } from "./auth/mailer.js";
import { createAuthMetrics } from "./auth/metrics.js";
import { createGoogleVerifier } from "./auth/oauth.js";
import { createPostgresAuthRepository } from "./auth/repository.js";
import { createAuthService } from "./auth/service.js";
import { createAuthApp } from "./auth/app.js";
import { createTokenService } from "./auth/tokens.js";
import { readEnv } from "./config/env.js";

const config = readEnv();
const metrics = createAuthMetrics();
const repository = createPostgresAuthRepository(config.databaseUrl);
const tokenService = await createTokenService(config);
const mailer = createNoopMailer();
const googleVerifier = createGoogleVerifier(config.googleClientId);

const authService = createAuthService({
  repository,
  tokenService,
  mailer,
  metrics,
  config,
  googleVerifier,
});

const app = createAuthApp({ authService, tokenService, metrics, config });
const server = app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`Auth server listening on port ${config.port}`);
});

process.on("SIGTERM", async () => {
  server.close(async () => {
    await repository.close();
    process.exit(0);
  });
});

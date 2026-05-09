import { createNoopMailer } from "./auth/mailer.js";
import { createAuthMetrics } from "./auth/metrics.js";
import { createGoogleVerifier } from "./auth/oauth.js";
import { createPostgresAuthRepository } from "./auth/repository.js";
import { createAuthService } from "./auth/service.js";
import { createAuthApp } from "./auth/app.js";
import { createTokenService } from "./auth/tokens.js";
import { readEnv } from "./config/env.js";
import { createSearchModule, getEmbeddingFromGemini } from "./search.js";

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

// Register search routes (products/users/ownership queries)
const searchModule = createSearchModule(config.databaseUrl, {
  apiKey: config.geminiApiKey,
  embedUrl: config.geminiEmbedUrl,
});

app.get('/search', async (req, res) => {
  try {
    const { tenantId, q, scope = 'products', mode = 'text', useSemantic = 'false', limit } = req.query;
    if (!q) return res.status(400).json({ error: 'q (query) is required' });
    const l = limit ? Number.parseInt(limit, 10) : undefined;
    const semantic = useSemantic === 'true' || useSemantic === '1';

    if (scope === 'tenants' || scope === 'companies') {
      const rows = await searchModule.textSearchTenants({ q, limit: l });
      return res.json({ results: rows });
    }

    if (!tenantId) return res.status(400).json({ error: 'tenantId is required' });

    if (scope === 'users') {
      const rows = await searchModule.textSearchUsers({ tenantId, q, limit: l });
      return res.json({ results: rows });
    }

    if (scope === 'ownership' || scope === 'bindings') {
      const rows = await searchModule.textSearchOwnership({ tenantId, q, limit: l });
      return res.json({ results: rows });
    }

    if (scope === 'products') {
      if (semantic) {
        const vector = await getEmbeddingFromGemini(q, { apiKey: config.geminiApiKey, embedUrl: config.geminiEmbedUrl });
        if (vector) {
          const rows = await searchModule.semanticSearchProducts({ tenantId, vector, limit: l });
          return res.json({ results: rows });
        }
        // fallthrough to text if embedding not available
      }

      if (mode === 'fuzzy') {
        const rows = await searchModule.fuzzySearchProducts({ tenantId, q, limit: l });
        return res.json({ results: rows });
      }

      const rows = await searchModule.textSearchProducts({ tenantId, q, limit: l });
      return res.json({ results: rows });
    }

    return res.status(400).json({ error: 'unsupported scope' });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('search error', err);
    return res.status(500).json({ error: 'internal' });
  }
});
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

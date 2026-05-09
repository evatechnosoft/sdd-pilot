import express from "express";

import { createRateLimiter } from "./rate-limit.js";

function requestMeta(req) {
  return {
    ip: req.ip,
    userAgent: req.get("user-agent") ?? null,
  };
}

export function createAuthApp({ authService, tokenService, metrics, config }) {
  const app = express();
  app.use(express.json());

  const loginLimiter = createRateLimiter({
    windowMs: config.loginRateLimitWindowMs,
    max: config.loginRateLimitMax,
    keyFn: (req) => `${req.ip}|${(req.body?.email ?? "").toLowerCase()}`,
    metrics,
    metricPrefix: "auth_login_rate_limit",
  });

  const resetLimiter = createRateLimiter({
    windowMs: config.resetRateLimitWindowMs,
    max: config.resetRateLimitMax,
    keyFn: (req) => `${req.ip}|${(req.body?.email ?? "").toLowerCase()}`,
    metrics,
    metricPrefix: "auth_reset_rate_limit",
  });

  app.post("/register", async (req, res, next) => {
    try {
      const result = await authService.register({
        tenantId: req.body.tenantId,
        email: req.body.email,
        password: req.body.password,
        role: req.body.role,
        requestMeta: requestMeta(req),
      });
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/login", loginLimiter, async (req, res, next) => {
    try {
      const result = await authService.login({
        tenantId: req.body.tenantId,
        email: req.body.email,
        password: req.body.password,
        requestMeta: requestMeta(req),
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/token/refresh", async (req, res, next) => {
    try {
      const result = await authService.refresh({
        refreshToken: req.body.refreshToken,
        requestMeta: requestMeta(req),
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/password-reset/request", resetLimiter, async (req, res, next) => {
    try {
      const result = await authService.requestPasswordReset({
        tenantId: req.body.tenantId,
        email: req.body.email,
        requestMeta: requestMeta(req),
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/password-reset/confirm", async (req, res, next) => {
    try {
      const result = await authService.confirmPasswordReset({
        token: req.body.token,
        newPassword: req.body.newPassword,
        requestMeta: requestMeta(req),
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/oauth/google", async (req, res, next) => {
    try {
      const result = await authService.loginWithGoogle({
        tenantId: req.body.tenantId,
        idToken: req.body.idToken,
        requestMeta: requestMeta(req),
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/admin/revoke", async (req, res, next) => {
    try {
      if (config.adminApiKey) {
        const provided = req.get("x-admin-api-key");
        if (provided !== config.adminApiKey) {
          return res.status(403).json({ error: "FORBIDDEN" });
        }
      }

      const result = await authService.adminRevoke({
        tenantId: req.body.tenantId,
        userId: req.body.userId,
        reason: req.body.reason,
        requestMeta: requestMeta(req),
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.get("/metrics", (req, res) => {
    if (!config.enableAuthMetrics) {
      return res.status(404).json({ error: "METRICS_DISABLED" });
    }

    res.set("content-type", "text/plain; version=0.0.4; charset=utf-8");
    res.send(metrics.asPrometheus());
  });

  app.get("/.well-known/jwks.json", (req, res) => {
    res.json(tokenService.jwks());
  });

  app.use((error, req, res, next) => {
    if (error?.code) {
      return res.status(error.status ?? 400).json({
        error: error.code,
        message: error.message,
      });
    }

    return res.status(500).json({
      error: "INTERNAL_ERROR",
      message: "Unexpected error",
    });
  });

  return app;
}

export function createRateLimiter({ windowMs, max, keyFn, metrics, metricPrefix }) {
  const buckets = new Map();

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    const key = keyFn(req);
    const current = buckets.get(key);

    if (!current || now > current.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (current.count >= max) {
      metrics.increment(`${metricPrefix}_throttled_total`, { route: req.path });
      res.status(429).json({ error: "TOO_MANY_REQUESTS" });
      return;
    }

    current.count += 1;
    next();
  };
}

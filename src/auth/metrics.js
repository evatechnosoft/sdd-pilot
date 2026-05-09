export function createAuthMetrics() {
  const counters = new Map();

  function increment(name, labels = {}) {
    const labelKey = Object.entries(labels)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(",");
    const key = `${name}|${labelKey}`;
    counters.set(key, (counters.get(key) ?? 0) + 1);
  }

  function snapshot() {
    return Array.from(counters.entries()).map(([key, value]) => {
      const [name, labelKey] = key.split("|");
      return { name, labels: labelKey, value };
    });
  }

  function asPrometheus() {
    return snapshot()
      .map(({ name, labels, value }) => {
        if (!labels) return `${name} ${value}`;
        const renderedLabels = labels
          .split(",")
          .filter(Boolean)
          .map((pair) => {
            const [k, v] = pair.split("=");
            return `${k}="${v}"`;
          })
          .join(",");
        return `${name}{${renderedLabels}} ${value}`;
      })
      .join("\n");
  }

  return {
    increment,
    snapshot,
    asPrometheus,
  };
}

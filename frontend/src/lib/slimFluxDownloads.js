const backend = (process.env.REACT_APP_BACKEND_URL || "").trim().replace(/\/+$/, "");
export const slimFluxDownloadsEndpoint = backend + "/api/slimflux/downloads";
const cacheKey = "slimflux.lifetime.v1";
const initial = { end: "2026-12-21", total: 2287 };
const listeners = new Set();

function valid(stats) {
  return typeof stats?.end === "string" && /^\d{4}-\d{2}-\d{2}$/.test(stats.end)
    && new Date(stats.end).getUTCDay() === 1 && stats.end >= initial.end
    && Number.isSafeInteger(stats.total) && stats.total >= initial.total;
}

function cached() {
  try {
    const stats = JSON.parse(localStorage.getItem(cacheKey));
    if (valid(stats)) return stats;
  } catch { /* Storage may be disabled. */ }
  return initial;
}

let latest = cached();

export function saveSlimFluxDownloads(stats) {
  if (!valid(stats) || (stats.end === latest.end && stats.total === latest.total)) return;
  latest = { end: stats.end, total: stats.total };
  try { localStorage.setItem(cacheKey, JSON.stringify(latest)); } catch { /* Keep in memory. */ }
  listeners.forEach(listener => listener(latest));
}

export const slimFluxDownloadUpdates = {
  current: () => latest,
  subscribe(listener) {
    listeners.add(listener);
    listener(latest);
    return () => listeners.delete(listener);
  },
};

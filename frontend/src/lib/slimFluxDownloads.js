const backend = (process.env.REACT_APP_BACKEND_URL || "").trim().replace(/\/+$/, "");
const endpoint = backend + "/api/slimflux/downloads";
const cacheKey = "slimflux.lifetime.v1";
const initial = { end: "2026-12-24", total: 2400 };
const listeners = new Set();
const refreshInterval = 60000;
let timer;
let pending;
let nextCheck = 0;

function valid(stats) {
  const end = new Date(stats?.end);
  return typeof stats?.end === "string" && Number.isFinite(end.getTime())
    && end.toISOString().slice(0, 10) === stats.end && stats.end >= initial.end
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
  if (!valid(stats) || stats.end < latest.end ||
      (stats.end === latest.end && stats.total === latest.total)) return;
  latest = { end: stats.end, total: stats.total };
  try { localStorage.setItem(cacheKey, JSON.stringify(latest)); } catch { /* Keep in memory. */ }
  listeners.forEach(listener => listener(latest));
}

function refresh() {
  if (document.hidden || pending || Date.now() < nextCheck) return;
  nextCheck = Date.now() + refreshInterval;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  pending = fetch(endpoint, { signal: controller.signal, cache: "no-store" })
    .then(response => {
      if (!response.ok) throw new Error("npm totals unavailable");
      return response.json();
    })
    .then(saveSlimFluxDownloads)
    .catch(() => { /* Keep the last verified count until the next check. */ })
    .finally(() => { clearTimeout(timeout); pending = null; });
}

function syncStorage(event) {
  if (event.key === cacheKey) saveSlimFluxDownloads(cached());
}

export function formatSlimFluxDownloads(stats, bold = false) {
  const date = new Date(stats.end).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  const count = `${stats.total.toLocaleString("en-US")} total npm downloads`;
  return `${bold ? `**${count}**` : count} across three packages as of ${date}.`;
}

export const slimFluxDownloadUpdates = {
  current: () => latest,
  subscribe(listener) {
    saveSlimFluxDownloads(cached());
    listeners.add(listener);
    if (listeners.size === 1) {
      refresh();
      timer = setInterval(refresh, refreshInterval);
      window.addEventListener("focus", refresh);
      window.addEventListener("storage", syncStorage);
      document.addEventListener("visibilitychange", refresh);
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size) return;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", syncStorage);
      document.removeEventListener("visibilitychange", refresh);
    };
  },
};

import { useEffect, useState } from "react";
import { slimFlux, slimFluxSnapshot } from "../data/mock";

const cacheKey = "slimflux.weekly.v1";
const day = 86400000;
const iso = time => new Date(time).toISOString().slice(0, 10);
let pending;

function lastSaturday(now) {
  return iso(now - (new Date(now).getUTCDay() + 1) * day);
}

function cached() {
  try {
    const value = JSON.parse(localStorage.getItem(cacheKey));
    if (value?.end >= slimFluxSnapshot.end && value.end <= lastSaturday(Date.now()) &&
        new Date(value.end).getUTCDay() === 6 && Number.isSafeInteger(value.total) && value.total >= 0) {
      return value;
    }
  } catch { /* Storage can be disabled. */ }
  return slimFluxSnapshot;
}

async function refresh(end) {
  const start = iso(Date.parse(end) - 6 * day);
  // On Sunday, require npm's own rolling window to have reached Saturday.
  const period = new Date().getUTCDay() === 0 ? "last-week" : `${start}:${end}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const counts = await Promise.all(slimFlux.packages.map(async ({ name }) => {
      const response = await fetch(`https://api.npmjs.org/downloads/point/${period}/${name}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("npm statistics unavailable");
      const data = await response.json();
      if (data.package !== name || data.start !== start || data.end !== end ||
          !Number.isSafeInteger(data.downloads) || data.downloads < 0) {
        throw new Error("Incomplete npm reporting period");
      }
      return data.downloads;
    }));
    const result = { end, total: counts.reduce((sum, count) => sum + count, 0) };
    try { localStorage.setItem(cacheKey, JSON.stringify(result)); } catch { /* Use in memory. */ }
    return result;
  } finally {
    clearTimeout(timeout);
  }
}

export default function useSlimFluxDownloads() {
  const [stats, setStats] = useState(cached);
  useEffect(() => {
    let active = true;
    function check() {
      const end = lastSaturday(Date.now());
      if (stats.end >= end) return;
      pending ??= refresh(end).finally(() => { pending = null; });
      pending.then(result => { if (active) setStats(result); }).catch(() => {
        // Keep the dated snapshot if npm hasn't published the full week yet.
      });
    }
    check();
    const timer = setInterval(check, 3600000);
    return () => { active = false; clearInterval(timer); };
  }, [stats.end]);
  return stats;
}

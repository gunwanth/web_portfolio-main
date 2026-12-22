import { useEffect, useState } from "react";
import { slimFlux } from "../data/mock";

const cacheKey = "slimflux.lifetime.v1";
// Verified npm totals from first publication through Monday, inclusive.
const initial = { end: "2026-12-21", total: 736 + 777 + 774 };
const day = 86400000;
const iso = time => new Date(time).toISOString().slice(0, 10);
let latest = initial;
let pending;

function lastMonday(now) {
  return iso(now - ((new Date(now).getUTCDay() + 5) % 7 + 1) * day);
}

function cached() {
  try {
    const value = JSON.parse(localStorage.getItem(cacheKey));
    if (value?.end > latest.end && value.end <= lastMonday(Date.now()) &&
        new Date(value.end).getUTCDay() === 1 && iso(Date.parse(value.end)) === value.end &&
        Number.isSafeInteger(value.total) && value.total >= latest.total) {
      latest = value;
    }
  } catch { /* Storage may be disabled. */ }
  return latest;
}

async function refresh(previous, end) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    let total = previous.total;
    // Catch up after missed weeks in non-overlapping, bounded npm ranges.
    for (let from = Date.parse(previous.end) + day; from <= Date.parse(end); from += 364 * day) {
      const start = iso(from);
      const through = iso(Math.min(from + 363 * day, Date.parse(end)));
      const counts = await Promise.all(slimFlux.packages.map(async ({ name }) => {
        const get = async period => {
          const response = await fetch(`https://api.npmjs.org/downloads/point/${period}/${name}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error("npm unavailable");
          return response.json();
        };
        // On Tuesday npm may still be processing Monday's downloads.
        let data;
        if (through === iso(Date.now() - day)) {
          data = await get("last-week");
          if (data.end !== through) throw new Error("npm reporting delayed");
        }
        if (data?.start !== start) data = await get(`${start}:${through}`);
        if (data.package !== name || data.start !== start || data.end !== through ||
            !Number.isSafeInteger(data.downloads) || data.downloads < 0) {
          throw new Error("Incomplete npm counts");
        }
        return data.downloads;
      }));
      total = counts.reduce((sum, count) => sum + count, total);
    }
    latest = { end, total };
    try { localStorage.setItem(cacheKey, JSON.stringify(latest)); } catch { /* Keep in memory. */ }
    return latest;
  } finally {
    clearTimeout(timeout);
  }
}

export default function useSlimFluxDownloads() {
  const [stats, setStats] = useState(cached);
  useEffect(() => {
    let active = true;
    function check() {
      const previous = cached();
      setStats(previous);
      const end = lastMonday(Date.now());
      if (previous.end >= end) return;
      pending ??= refresh(previous, end).finally(() => { pending = null; });
      pending.then(result => { if (active) setStats(result); }).catch(() => {
        // Retry later without displaying a partial total.
      });
    }
    check();
    const timer = setInterval(check, 3600000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  const date = new Date(stats.end).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  return `${stats.total.toLocaleString("en-US")} total npm downloads across three packages as of ${date}.`;
}

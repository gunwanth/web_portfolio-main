import { useEffect, useState } from "react";
import { slimFluxDownloadsEndpoint, saveSlimFluxDownloads, slimFluxDownloadUpdates } from "../lib/slimFluxDownloads";

let pending;

export default function useSlimFluxDownloads() {
  const [stats, setStats] = useState(slimFluxDownloadUpdates.current);
  useEffect(() => {
    const unsubscribe = slimFluxDownloadUpdates.subscribe(setStats);
    let nextCheck = 0;
    function check() {
      if (Date.now() < nextCheck) return;
      nextCheck = Date.now() + 60000;
      if (pending) return;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      pending = fetch(slimFluxDownloadsEndpoint, { signal: controller.signal, cache: "no-store" })
        .then(response => {
          if (!response.ok) throw new Error("npm totals unavailable");
          return response.json();
        })
        .then(saveSlimFluxDownloads)
        .catch(() => { /* Keep the last dated total when the API is unavailable. */ })
        .finally(() => { clearTimeout(timeout); pending = null; });
    }
    check();
    const timer = setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => {
      unsubscribe();
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);
  const date = new Date(stats.end).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  return `${stats.total.toLocaleString("en-US")} total npm downloads across three packages as of ${date}.`;
}

import { useSyncExternalStore } from "react";
import { formatSlimFluxDownloads, slimFluxDownloadUpdates } from "../lib/slimFluxDownloads";

const inactive = () => () => {};

export default function useSlimFluxDownloads({ enabled = true, bold = false } = {}) {
  const stats = useSyncExternalStore(
    enabled ? slimFluxDownloadUpdates.subscribe : inactive,
    slimFluxDownloadUpdates.current,
  );
  return formatSlimFluxDownloads(stats, bold);
}

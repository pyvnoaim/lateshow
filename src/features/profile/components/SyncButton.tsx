"use client";

import { RefreshCw } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { useExtension } from "@/components/useExtension";
import { SYNCED, useSync } from "@/components/useSync";

/**
 * Your profile, beside Settings: syncs every site you synced before in one go, so a new week of watching comes in
 * without a trip to Settings › Import. The extension runs them one after another (its queue), the page refreshes
 * after each. Only once this browser's extension is connected.
 */
/** `sources`: everything you imported from, by name */
export function SyncButton({ sources }: { sources: string[] }) {
  const sites = SYNCED.filter((s) => sources.includes(s));
  const ext = useExtension();
  const sync = useSync();
  if (!ext?.version || !ext.keyId || !sites.length) return null;
  const s = sync.state;
  const label = sync.busy
    ? `Syncing ${s!.site}`
    : s?.phase === "error" // useSync drops old failures
      ? `${s.site} didn't sync`
      : "Sync";

  return (
    <button
      type="button"
      disabled={sync.busy}
      // ponytail: a second apart, extensions up to 0.7.9 started two syncs asked at once side by side (background.ts)
      onClick={() => sites.forEach((site, i) => setTimeout(() => sync.start(site), i * 1000))}
      data-tip={sync.busy ? undefined : `Bring in what's new from ${sites.join(", ")}`}
      className={`${buttonStyles("text", "text")} inline-flex items-center gap-1.5`}
    >
      <RefreshCw size={14} strokeWidth={2} aria-hidden className={sync.busy ? "animate-spin" : ""} />
      {label}
    </button>
  );
}

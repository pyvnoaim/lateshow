"use client";

import { RefreshCw } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { useExtension } from "@/components/useExtension";
import { SYNCED, syncStep, useSync } from "@/components/useSync";

/**
 * Your profile, beside Settings: syncs every site you synced before in one go, so a new week of watching comes in
 * without a trip to Settings › Import. The extension runs them one after another (its queue), the page refreshes
 * after each. Only once this browser's extension is connected. Hover says where it is.
 */
/** `sources`: everything you imported from, by name */
export function SyncButton({ sources }: { sources: string[] }) {
  const sites = SYNCED.filter((s) => sources.includes(s));
  const ext = useExtension();
  const sync = useSync();
  if (!ext?.version || !ext.keyId || !sites.length) return null;
  const s = sync.state;
  const failed = s?.phase === "error" ? s : null; // useSync drops old failures
  const label = sync.busy
    ? `Syncing ${s!.site}`
    : failed?.outdated
      ? `${failed.site} needs an update`
      : failed
        ? `${failed.site} didn't sync`
        : "Sync";
  const queued = sync.busy ? (s!.queued ?? []).filter((q) => sites.includes(q)) : [];
  const [tip, meta] = sync.busy
    ? [`${s!.site} · ${syncStep(s!)}`, queued.length ? `Then ${queued.join(", ")}` : "In a background tab"]
    : failed
      ? [
          failed.outdated ? `The ${failed.site} reader needs an update` : (failed.message ?? "The sync stopped"),
          `Sync again: ${sites.join(", ")}`,
        ]
      : [`Bring in what's new from ${sites.join(", ")}`, undefined];
  // reading: how much there is isn't known yet, a light runs (like the popup). Matching: the share done
  const progress = !sync.busy
    ? undefined
    : s!.phase === "importing" && s!.total
      ? String(Math.round((100 * (s!.done ?? 0)) / s!.total))
      : "running";

  return (
    <button
      type="button"
      // not disabled while it runs: a disabled button gets no hover, and its tooltip is the progress
      aria-disabled={sync.busy}
      // ponytail: a second apart, extensions up to 0.7.9 started two syncs asked at once side by side (background.ts)
      onClick={() => !sync.busy && sites.forEach((site, i) => setTimeout(() => sync.start(site), i * 1000))}
      data-tip={tip}
      data-tip-meta={meta}
      data-tip-progress={progress}
      className={`${buttonStyles("text", "text")} inline-flex items-center gap-1.5`}
    >
      <RefreshCw size={14} strokeWidth={2} aria-hidden className={sync.busy ? "animate-spin" : ""} />
      {label}
    </button>
  );
}

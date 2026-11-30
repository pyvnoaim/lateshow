"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** What the extension reports about its sync (background.ts), `queued`: sites waiting their turn */
export type SyncState = {
  site: string;
  phase: string;
  read?: number;
  done?: number;
  total?: number;
  message?: string;
  queued?: string[];
  at: number;
};

/** The sites the extension syncs by itself, the others come from a file */
export const SYNCED = ["Netflix", "Prime Video", "Crunchyroll"];

/**
 * Sync through the extension from this page: the page asks the extension's script here (lateshow.ts), which hands
 * it to the extension and reports its progress back. When a sync ends the page refreshes with what came in.
 */
export function useSync() {
  const router = useRouter();
  const [state, setState] = useState<SyncState | null>(null);
  useEffect(() => {
    const take = (e: MessageEvent) => {
      const d = e.data as { type?: string; state?: SyncState } | null;
      if (e.source !== window || d?.type !== "lateshow:sync-state" || !d.state) return;
      // an old failure (yesterday's) isn't news on this page
      if (d.state.phase === "error" && Date.now() - d.state.at > 10 * 60_000) return;
      setState((prev) => {
        // a sync that just ended: show what came in
        if (prev && ["reading", "importing"].includes(prev.phase) && d.state!.phase === "done") router.refresh();
        return d.state!;
      });
    };
    window.addEventListener("message", take);
    return () => window.removeEventListener("message", take);
  }, [router]);
  // a crashed sync ends after 5 minutes in the extension (background.ts), which reports that too
  const busy = Boolean(state && ["reading", "importing"].includes(state.phase));
  return {
    state,
    busy,
    start: (site: string) => window.postMessage({ type: "lateshow:sync-start", site }, location.origin),
  };
}

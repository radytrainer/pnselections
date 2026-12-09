"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { syncOutbox } from "@/lib/offline/sync";
import { listOutbox } from "@/lib/offline/store";
import { ensureOfflinePages, getBundleInfo } from "@/lib/offline/bundle";

const RETRY_INTERVAL_MS = 30_000;
/** Wait before re-saving offline pages, so it never competes with the page the user just opened. */
const PAGES_DELAY_MS = 5_000;

/**
 * Sends offline changes automatically: on load, when the connection returns,
 * and every 30s while any are waiting. On a device that downloaded Field Mode,
 * also keeps its pages saved for offline use (e.g. a page added by an app
 * update after the download), so nobody has to download again for it.
 */
export function OfflineSyncAgent() {
  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (cancelled || !navigator.onLine) return;
      const result = await syncOutbox().catch(() => null);
      if (!result || cancelled) return;
      if (result.sent > 0) {
        toast.success(`Synced ${result.sent} offline change${result.sent === 1 ? "" : "s"} to the server`);
      }
      if (result.failed > 0) {
        toast.error(`${result.failed} offline change${result.failed === 1 ? " was" : "s were"} rejected — open the sync menu to review`);
      }
    }

    async function keepPagesOffline() {
      if (cancelled || !navigator.onLine) return;
      if (await getBundleInfo()) await ensureOfflinePages();
    }

    run();
    const pagesTimer = window.setTimeout(keepPagesOffline, PAGES_DELAY_MS);
    window.addEventListener("online", run);
    const timer = window.setInterval(async () => {
      if ((await listOutbox()).some((i) => i.status === "pending")) run();
    }, RETRY_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.removeEventListener("online", run);
      window.clearInterval(timer);
      window.clearTimeout(pagesTimer);
    };
  }, []);

  return null;
}

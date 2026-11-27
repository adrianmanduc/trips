"use client";

import { useQuery } from "@tanstack/react-query";
import { CloudDownloadIcon, WifiOffIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useFormatter, useNow } from "next-intl";
import {
  useEffect, useState, useSyncExternalStore
} from "react";

import { SettingsCard } from "@/components/common/settings-card";
import { Button } from "@/components/ui/button";
import { toastManager } from "@/components/ui/toast";
import { useIsOnline } from "@/hooks/use-is-online";
import { useText } from "@/hooks/use-text";
import {
  canSaveOffline, keepPage, offlineSavedAt, onWorkerControl, registerOfflineWorker, saveForOffline, setOfflineSavedAt
} from "@/lib/offline";

import { tripQueries } from "../../api/queries";
import { useTripContext } from "../shell/trip-context";

import { offlinePagesFor } from "./offline-pages";

import type { TripView } from "../../domain/trip-days";
import type { SaveProgress } from "@/lib/offline";

const SAVED_EVENT = "trips:offline-saved";

/** How long someone stays on a Travel page before a copy of it is kept for offline. */
const KEEP_AFTER_MS = 3_000;

/**
 * Data Saver on, or a 2G-class connection: pages aren't kept in the background
 * then (Save for offline in Settings still keeps them all, on request).
 */
function isSlowOrSaving(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean, effectiveType?: string } }).connection;

  return Boolean(connection?.saveData) || /2g/.test(connection?.effectiveType ?? "");
}
function subscribeToSaves(onChange: () => void) {
  window.addEventListener(SAVED_EVENT, onChange);
  window.addEventListener("storage", onChange);

  return () => {
    window.removeEventListener(SAVED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** When this trip was last saved for offline on this device; null on the server and before any save. */
function useSavedAt(tripId: string): string | null {
  return useSyncExternalStore(subscribeToSaves, () => offlineSavedAt(tripId), () => null);
}

/**
 * For a member's trip: registers the offline worker, keeps each page as it's
 * opened (so the pages you visit work without a signal), and says so when
 * there's no connection. Share-link viewers never get it: nothing they see is
 * kept on their device.
 */
export function TripOfflineSupport() {
  const t = useText("offline");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const pathname = usePathname();
  const isOnline = useIsOnline();
  const { tripId } = useTripContext();
  // Subscribed, so the banner's "saved …" follows the data it shows.
  const { dataUpdatedAt: loadedAt } = useQuery(tripQueries.detail(tripId));

  useEffect(() => {
    registerOfflineWorker();
  }, []);

  useEffect(() => {
    const keepThisPage = () => {
      if (navigator.onLine && !isSlowOrSaving()) {
        keepPage(window.location.pathname);
      }
    };
    // Kept once someone stays on a page, not for every day flicked past: each copy is the whole page again.
    const timer = window.setTimeout(keepThisPage, KEEP_AFTER_MS);
    // On a first visit the worker takes over only once installed: keep this page then.
    const stopWatching = onWorkerControl(keepThisPage);

    return () => {
      window.clearTimeout(timer);
      stopWatching();
    };
  }, [pathname]);

  if (isOnline) {
    return null;
  }

  return (
    <p className="mb-5 flex items-start gap-2.5 rounded-xl border border-callout-tip-border bg-callout-tip px-3 py-2.5 text-sm" role="status">
      <WifiOffIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {loadedAt ? t("banner", { when: format.relativeTime(new Date(loadedAt), now) }) : t("bannerUndated")}
    </p>
  );
}

/**
 * "Save for offline" on the trip's Settings (members, both layouts): keeps
 * every Travel page of the trip (and the trip list) on this device in one go,
 * with progress, then remembers when.
 */
export function SaveOfflineCard({ trip, tripId }: { tripId: string, trip: TripView }) {
  const t = useText("offline");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const isOnline = useIsOnline();
  const savedAt = useSavedAt(tripId);
  const [progress, setProgress] = useState<SaveProgress | null>(null);
  const saving = progress !== null;

  const save = async () => {
    if (saving) {
      return;
    }

    if (!(await canSaveOffline())) {
      toastManager.add({ title: t("unavailable"), type: "error" });
      return;
    }

    const pages = offlinePagesFor(tripId, trip);
    setProgress({ done: 0, total: pages.length });

    try {
      const result = await saveForOffline(pages, setProgress);

      if (result.saved > 0) {
        setOfflineSavedAt(tripId, new Date().toISOString());
        window.dispatchEvent(new Event(SAVED_EVENT));
      }

      if (result.quota) {
        toastManager.add({ title: t("quota"), type: "error" });
      } else if (result.failed > 0) {
        toastManager.add({ description: t("partialDescription"), title: t("partial", result), type: "warning" });
      } else {
        toastManager.add({ description: t("savedDescription", { count: result.saved }), title: t("saved"), type: "success" });
      }
    } catch {
      toastManager.add({ title: t("unavailable"), type: "error" });
    } finally {
      setProgress(null);
    }
  };

  return (
    <SettingsCard title={t("save")}>
      <p className="max-w-prose text-sm text-muted-foreground">{t("saveHint")}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button color="secondary" disabled={saving || !isOnline} size="sm" variant="outline" onClick={() => void save()}>
          <CloudDownloadIcon aria-hidden="true" />
          {saving ? t("saving", progress) : t("save")}
        </Button>
        {!saving && (
          <span className="text-sm text-muted-foreground">
            {savedAt ? t("savedAt", { when: format.relativeTime(new Date(savedAt), now) }) : t("notSaved")}
          </span>
        )}
      </div>
      {!isOnline && <p className="text-sm text-muted-foreground">{t("needsConnection")}</p>}
      {/* Always present, so screen readers announce progress from the first update. */}
      <span aria-live="polite" className="sr-only">{saving ? t("saving", progress) : ""}</span>
    </SettingsCard>
  );
}

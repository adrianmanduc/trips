"use client";

import { useQuery } from "@tanstack/react-query";
import { CloudDownloadIcon, WifiOffIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useFormatter, useNow } from "next-intl";
import {
  useEffect, useId, useState, useSyncExternalStore
} from "react";

import { toastManager } from "@/components/ui/toast";
import { useIsOnline } from "@/hooks/use-is-online";
import { useText } from "@/hooks/use-text";
import {
  canSaveOffline, keepPage, offlineSavedAt, onWorkerControl, registerOfflineWorker, saveForOffline, setOfflineSavedAt
} from "@/lib/offline";
import { cn } from "@/utils/styles";

import { tripQueries } from "../../api/queries";
import { NAV_ITEM_CLASS } from "../shell/nav-styles";
import { useTripContext } from "../shell/trip-context";

import { offlinePagesFor } from "./offline-pages";

import type { TripView } from "../../domain/trip-days";
import type { SaveProgress } from "@/lib/offline";

const SAVED_EVENT = "trips:offline-saved";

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
      if (navigator.onLine) {
        keepPage(window.location.pathname);
      }
    };

    keepThisPage();

    // On a first visit the worker takes over only once installed: keep this page then.
    return onWorkerControl(keepThisPage);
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
 * "Save for offline": keeps every Travel page of the trip (and the trip list)
 * on this device in one go, with progress, then remembers when. For members,
 * in the phone's More sheet and the desktop sidebar.
 */
export function SaveOfflineButton({ className, trip, tripId }: { tripId: string, trip: TripView, className?: string }) {
  const t = useText("offline");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const isOnline = useIsOnline();
  const savedAt = useSavedAt(tripId);
  const [progress, setProgress] = useState<SaveProgress | null>(null);
  const hintId = useId();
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
    <>
      <button
        aria-describedby={hintId}
        className={cn(NAV_ITEM_CLASS, "w-full text-start text-foreground/80 disabled:opacity-60", className)}
        disabled={saving || !isOnline}
        title={t("saveHint")}
        type="button"
        onClick={() => void save()}
      >
        <CloudDownloadIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-col">
          <span>{saving ? t("saving", progress) : t("save")}</span>
          {!saving && savedAt && (
            <span className="truncate text-xs text-muted-foreground">{t("savedAt", { when: format.relativeTime(new Date(savedAt), now) })}</span>
          )}
        </span>
      </button>
      <span className="sr-only" id={hintId}>{t("saveHint")}</span>
      {/* Always present, so screen readers announce progress from the first update. */}
      <span aria-live="polite" className="sr-only">{saving ? t("saving", progress) : ""}</span>
    </>
  );
}

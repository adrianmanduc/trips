"use client";

import { MapPinnedIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useText } from "@/hooks/use-text";

import type { MapOpening } from "./use-open-map";

/**
 * In the map's place until there is a map to draw: the "Show map" button
 * where the map waits to be asked for (every map shown is one counted load),
 * a placeholder while the server is asked, and the notice when the
 * application's daily cap on map loads is reached.
 */
export function MapNotOpen({ onOpen, status }: { status: Exclude<MapOpening["status"], "open" | "unconfigured">, onOpen: () => void }) {
  const t = useText("trips.trip.guides.map");

  if (status === "opening") {
    return (
      <>
        <Skeleton className="size-full rounded-none" />
        <span className="sr-only" role="status">{t("show.opening")}</span>
      </>
    );
  }

  return (
    <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
      {status === "waiting" && (
        <>
          <Button onClick={onOpen}>
            <MapPinnedIcon aria-hidden="true" />
            {t("show.button")}
          </Button>
          <p className="text-sm text-muted-foreground">{t("show.hint")}</p>
        </>
      )}
      {status === "limit" && (
        <p role="status">
          <span className="block font-medium">{t("show.limit")}</span>
          <span className="mt-1 block text-sm text-muted-foreground">{t("show.limitHint")}</span>
        </p>
      )}
      {status === "failed" && (
        <>
          <p className="font-medium" role="status">{t("unavailable")}</p>
          <Button color="secondary" size="sm" variant="outline" onClick={onOpen}>{t("tryAgain")}</Button>
        </>
      )}
    </div>
  );
}

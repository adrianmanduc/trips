"use client";

import { ArrowRightIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useCallback, useMemo, useRef, useState } from "react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";

import { getMapFeatures } from "../../../domain/map-features";
import { MapErrorBoundary } from "../../map/map-error-boundary";
import { MapNotOpen } from "../../map/map-not-open";
import { MapAccessProvider } from "../../map/map-settings";
import { TripMapCanvas } from "../../map/trip-map-canvas";
import { useMapPins } from "../../map/use-map-pins";
import { useOpenMap } from "../../map/use-open-map";
import { useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";

import type { MapFeatures } from "../../../domain/map-features";
import type { MapCanvasRoute } from "../../map/map-canvas";

/** Where the trip map opens on this day, and on one of its places. */
export function mapHref(base: string, sectionId: string, placeId?: string): string {
  const params = new URLSearchParams({ day: sectionId, ...(placeId ? { place: placeId } : {}) });

  return `${base}?${params.toString()}`;
}

/** What the day puts on a map; nothing when none of it has a location yet. */
export function useDayMapFeatures(sectionId: string): MapFeatures {
  const { model } = useTripContext();

  return useMemo(() => getMapFeatures(model.trip, { kind: "day", sectionId }), [model.trip, sectionId]);
}

const ignore = () => undefined;

/**
 * The day on a small map of its own: its places numbered in visiting order,
 * the hotel and the drive. Tapping a pin opens that place on the trip map,
 * where its card and the other days are. Like every map it is one counted
 * load, so where maps wait to be asked for it shows "Show map" first.
 */
export function DayMap({ features, sectionId }: { features: MapFeatures, sectionId: string }) {
  const t = useText("trips.trip.day.map");
  const tMap = useText("trips.trip.guides.map");
  const { layout, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const { open, opening } = useOpenMap();
  const [unavailable, setUnavailable] = useState(false);
  // Nothing is drawn over this map; the canvas only needs somewhere to look.
  const overlay = useRef<HTMLElement>(null);
  const pins = useMapPins(features.markers, null);
  const routes = useMemo<MapCanvasRoute[]>(() => features.routes.map((route) => ({
    color: route.color, dashed: !route.polyline, encodedPolyline: route.polyline, id: route.drivingPlanId, path: route.path,
  })), [features.routes]);
  const openPlace = useCallback((placeId: string) => router.push(mapHref(href("map"), sectionId, placeId)), [href, router, sectionId]);

  if (opening.status === "unconfigured") {
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      <div aria-label={t("canvas")} className="h-64 overflow-hidden rounded-xl border border-border bg-muted sm:h-80" role="region">
        <MapErrorBoundary fallback={<p className="p-4 text-sm text-muted-foreground">{tMap("unavailable")}</p>}>
          {unavailable
            ? <p className="p-4 text-sm text-muted-foreground">{tMap("unavailable")}</p>
            : opening.status === "open"
              ? (
                <MapAccessProvider value={opening.access}>
                  <TripMapCanvas
                    fitKey={sectionId}
                    mapKey="day"
                    markers={pins}
                    overlay={overlay}
                    routes={routes}
                    selectedId={null}
                    theme={resolvedTheme === "dark" ? "dark" : "light"}
                    onBackgroundClick={ignore}
                    onMarkerClick={openPlace}
                    onUnavailable={() => setUnavailable(true)}
                  />
                </MapAccessProvider>
              )
              : <MapNotOpen status={opening.status} onOpen={open} />}
        </MapErrorBoundary>
      </div>
      <Link
        className={`
          inline-flex min-h-11 items-center gap-1.5 self-start rounded-md text-sm font-medium text-brand-text outline-none hover:underline
          focus-visible:ring-2 focus-visible:ring-ring
        `}
        href={mapHref(href("map"), sectionId)}
      >
        {t("openTripMap")}
        <ArrowRightIcon aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}

"use client";

import { MapPinIcon } from "lucide-react";
import { useTheme } from "next-themes";
import {
  createContext, useCallback, useContext, useMemo, useRef, useState
} from "react";

import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { getMapFeatures } from "../../../domain/map-features";
import { MapErrorBoundary } from "../../map/map-error-boundary";
import { MapNotOpen } from "../../map/map-not-open";
import { MapAccessProvider } from "../../map/map-settings";
import { TripMapCanvas } from "../../map/trip-map-canvas";
import { useMapPins } from "../../map/use-map-pins";
import { useOpenMap } from "../../map/use-open-map";
import { useTripContext } from "../../shell/trip-context";

import type { MapMarker, MapScope } from "../../../domain/map-features";
import type { MapCanvasRoute } from "../../map/map-canvas";
import type { ReactNode } from "react";

type Guide = Extract<MapScope, { kind: "guide" }>["guide"];

/** What a list row needs from the map beside it. */
type GuideMapApi = {
  /** The place is a pin on this page's map. */
  has: (placeId: string) => boolean,
  /** Shows the map (asking for it if need be) on that place. */
  show: (placeId: string) => void
};

const GuideMapContext = createContext<GuideMapApi | null>(null);

/**
 * The element of the list that a pin belongs to: the hotel's or the drive's
 * section (which open themselves when the address names them), or a
 * restaurant's row.
 */
function rowOf(guide: Guide, marker: MapMarker): { hash?: string, element: Element | null } {
  if (guide === "restaurants") {
    return { element: document.querySelector(`[data-place-id="${CSS.escape(marker.id)}"]`) };
  }

  const ids = marker.uses.flatMap((use) => {
    if (guide === "hotels") {
      return use.type === "stay" ? [`hotel-${use.accommodationId}`] : [];
    }

    if (use.type === "stop" || use.type === "routeEnd") {
      return [`drive-${use.drivingPlanId}`];
    }

    return use.type === "carRental" ? [`rental-${use.carRentalId}`] : [];
  });
  const hash = ids.find((id) => document.getElementById(id));

  return { element: hash ? document.getElementById(hash) : null, hash };
}

/**
 * A guide's list with its places on a map: beside the list on wide screens,
 * where it stays in view while the list scrolls, and above it on narrower
 * ones. A pin jumps to its row; a row's "Show on map" goes to its pin. The
 * map is one counted load, so it waits for "Show map" unless a map was
 * already opened in this visit. Without anything to draw there is no panel.
 */
export function GuideWithMap({ children, guide }: { guide: Guide, children: ReactNode }) {
  const t = useText("trips.trip.guides.map");
  const { model } = useTripContext();
  const { resolvedTheme } = useTheme();
  const { open, opening } = useOpenMap({ onDemand: true });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const overlay = useRef<HTMLElement>(null);
  const features = useMemo(() => getMapFeatures(model.trip, { guide, kind: "guide" }), [guide, model.trip]);
  const pins = useMapPins(features.markers, selectedId);
  const routes = useMemo<MapCanvasRoute[]>(() => features.routes.map((route) => ({
    color: route.color, dashed: !route.polyline, encodedPolyline: route.polyline, id: route.id, path: route.path,
  })), [features.routes]);
  const selected = features.markers.find((marker) => marker.id === selectedId) ?? null;

  const api = useMemo<GuideMapApi>(() => ({
    has: (placeId) => features.markers.some((marker) => marker.id === placeId),
    show: (placeId) => {
      setSelectedId(placeId);
      open();
      // Above the list on a phone: bring the map back into view.
      panel.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    },
  }), [features.markers, open]);

  const jumpToRow = useCallback((placeId: string) => {
    const marker = features.markers.find((candidate) => candidate.id === placeId);

    setSelectedId(placeId);

    if (!marker) {
      return;
    }

    const { element, hash } = rowOf(guide, marker);

    if (hash) {
      // Hotels and drives open the section the address names, and scroll to it.
      window.location.hash = hash;
    }

    element?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }, [features.markers, guide]);
  const deselect = useCallback(() => setSelectedId(null), []);
  const showsMap = opening.status === "open" || opening.status === "opening";

  if (features.markers.length === 0 || opening.status === "unconfigured") {
    return children;
  }

  return (
    <GuideMapContext.Provider value={api}>
      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] xl:items-start xl:gap-6">
        <div className="flex min-w-0 flex-col gap-4">{children}</div>
        <aside ref={panel} aria-label={t("panel")} className="order-first scroll-mt-24 xl:sticky xl:top-24 xl:order-last">
          {/* Above the list (below `xl`) the map takes its height only once it is asked for. */}
          <div className={cn("overflow-hidden rounded-2xl border border-border bg-muted xl:h-[min(70svh,34rem)]", (showsMap || unavailable) && "h-56 sm:h-72")}>
            <MapErrorBoundary fallback={<p className="p-4 text-sm text-muted-foreground">{t("unavailable")}</p>}>
              {unavailable
                ? <p className="p-4 text-sm text-muted-foreground">{t("unavailable")}</p>
                : opening.status === "open"
                  ? (
                    <MapAccessProvider value={opening.access}>
                      <TripMapCanvas
                        fitKey={guide}
                        focus={selected?.position ?? null}
                        mapKey={guide}
                        markers={pins}
                        overlay={overlay}
                        routes={routes}
                        selectedId={selected?.id ?? null}
                        theme={resolvedTheme === "dark" ? "dark" : "light"}
                        onBackgroundClick={deselect}
                        onMarkerClick={jumpToRow}
                        onUnavailable={() => setUnavailable(true)}
                      />
                    </MapAccessProvider>
                  )
                  : <MapNotOpen compactUntilXl status={opening.status} onOpen={open} />}
            </MapErrorBoundary>
          </div>
        </aside>
      </div>
    </GuideMapContext.Provider>
  );
}

/** On a list row: goes to the row's place on the map beside the list. Nothing when the place is not on that map. */
export function ShowOnMapButton({ name, placeId }: { placeId: string | undefined, name: string }) {
  const t = useText("trips.trip.guides.map");
  const map = useContext(GuideMapContext);

  if (!map || !placeId || !map.has(placeId)) {
    return null;
  }

  return (
    <button
      aria-label={t("showNamed", { name })}
      className={`
        touch-target relative inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-brand-text outline-none hover:underline
        focus-visible:ring-2 focus-visible:ring-ring
      `}
      type="button"
      onClick={() => map.show(placeId)}
    >
      <MapPinIcon aria-hidden="true" className="size-3.5" />
      {t("showOnMap")}
    </button>
  );
}

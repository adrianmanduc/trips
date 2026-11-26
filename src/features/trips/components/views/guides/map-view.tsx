"use client";

import { MapPinnedIcon, MoveIcon, XIcon } from "lucide-react";
import { useTheme } from "next-themes";
import {
  useCallback, useMemo, useRef, useState
} from "react";

import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { Skeleton } from "@/components/ui/skeleton";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { placeOnMapChanges } from "../../../domain/edit/place-on-map";
import { getMapFeatures } from "../../../domain/map-features";
import { describePin, markerLinks } from "../../../domain/map-pins";
import { mapsLinkFor } from "../../../domain/maps-url";
import { useRecordVersion, useSaveTripChanges } from "../../edit/use-save-trip-changes";
import { MapErrorBoundary } from "../../map/map-error-boundary";
import {
  DayColorDisc, MapPinView, PLACE_KIND_ICONS, PlacingPinView
} from "../../map/map-pin";
import { MapAccessProvider, useMapSettings } from "../../map/map-settings";
import { TripMapCanvas, useMapConfigured } from "../../map/trip-map-canvas";
import { useOpenMap } from "../../map/use-open-map";
import { canEdit, useCanEdit, useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { ExternalLink } from "../day/day-parts";
import { useDayLabel } from "../use-day-label";

import { GuideEmpty, GuidePage } from "./guide-page";
import { missingKey, useKeepPlacesFresh } from "./map-lookup";
import { MissingLocations, PlacingBar } from "./map-placing";

import type { FoundLocation } from "./map-lookup";
import type { PlacingTarget } from "../../../domain/edit/place-on-map";
import type { MapMarker, MapPosition } from "../../../domain/map-features";
import type { MapMarkerLink } from "../../../domain/map-pins";
import type { TripDay, TripView } from "../../../domain/trip-days";
import type { TripChange } from "../../../schema/trip-changes";
import type { LocatedPlace } from "../../../types";
import type { MapCanvasMarker, MapCanvasRoute, MapUnavailableReason } from "../../map/map-canvas";
import type { MapOpening } from "../../map/use-open-map";

const CHIP = `
  touch-target relative inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card py-1 ps-1.5 pe-3 text-sm
  font-medium whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring
  motion-reduce:transition-none
`;

const CHIP_ON = "border-transparent bg-brand-subtle text-foreground";

/** Above every other pin, so the chosen one is never hidden. */
const SELECTED_Z = 1000;

/** How many changes one save of looked-up locations carries. */
const SAVE_CHUNK = 200;

/** The marker of what is being placed; no place has this id. */
const PLACING_ID = "placing";

/**
 * What is being placed and the spot picked for it so far. `found`: the spot
 * is where a search found the place; a tap or a drag makes it the person's own.
 */
type Placing = { target: PlacingTarget, position: MapPosition | null, found: LocatedPlace | null };

/** The days that have something on the map; choosing one shows only that day. */
function DayLegend({ active, days, onChange }: { days: TripDay[], active: string | null, onChange: (sectionId: string | null) => void }) {
  const t = useText("trips.trip.guides.map");
  const tDay = useText("trips.trip.day");
  const labelOf = useDayLabel();

  return (
    <div aria-label={t("legend")} className="-mx-1 flex scrollbar-subtle gap-2 overflow-x-auto p-1" role="group">
      <button aria-pressed={active === null} className={cn(CHIP, "ps-3", active === null && CHIP_ON)} type="button" onClick={() => onChange(null)}>
        {t("allDays")}
      </button>
      {days.map((day) => (
        <button
          key={day.sectionId}
          aria-pressed={active === day.sectionId}
          className={cn(CHIP, active === day.sectionId && CHIP_ON)}
          title={labelOf(day).title}
          type="button"
          onClick={() => onChange(active === day.sectionId ? null : day.sectionId)}
        >
          <DayColorDisc color={day.color} number={day.dayNumber} />
          <span className="max-w-40 truncate">{day.dayNumber === null ? day.title : tDay("number", { number: day.dayNumber })}</span>
        </button>
      ))}
    </div>
  );
}

/** What the chosen marker is and where the trip uses it, with a link to each of those pages. */
function PlaceCard({
  days, marker, onClose, onMove, onSelect, stacked, trip,
}: {
  marker: MapMarker,
  stacked: MapMarker[],
  days: TripDay[],
  trip: TripView,
  onClose: () => void,
  onSelect: (id: string) => void,
  /** Starts moving the pin; given to planners in Plan only. */
  onMove?: () => void
}) {
  const t = useText("trips.trip.guides.map.card");
  const tKinds = useText("trips.edit.placeSheet.kinds");
  const tDay = useText("trips.trip.day");
  const labelOf = useDayLabel();
  const { layout, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const { place } = marker;
  const Icon = PLACE_KIND_ICONS[place.kind];
  const where = [tKinds(place.kind), place.locality].filter(Boolean).join(" · ");

  const linkFor = (link: MapMarkerLink): { href: string, label: string } | null => {
    switch (link.type) {
      case "hotel": {
        const hotel = trip.accommodations.find((stay) => stay.id === link.accommodationId);

        return hotel ? { href: `${href("accommodations")}#hotel-${hotel.id}`, label: t("hotel", { name: hotel.name }) } : null;
      }
      case "drive": {
        const plan = trip.drivingPlans.find((candidate) => candidate.id === link.drivingPlanId);

        return plan ? { href: `${href("driving")}#drive-${plan.id}`, label: t("drive", { name: plan.title }) } : null;
      }
      case "rental": {
        const rental = trip.carRentals.find((candidate) => candidate.id === link.carRentalId);

        return rental ? { href: `${href("driving")}#rental-${rental.id}`, label: t("rental", { name: rental.company }) } : null;
      }
      case "restaurants":
        return { href: href("restaurants"), label: t("restaurants") };
      default:
        // Days are listed with their colour and stop number, from `marker.days`.
        return null;
    }
  };
  const links = markerLinks(marker).flatMap((link) => linkFor(link) ?? []);

  return (
    <section aria-labelledby="map-place-name" className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text">
          <Icon className="size-4.5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="text-lg font-semibold wrap-anywhere" id="map-place-name">{place.name}</h2>
          <p className="text-sm wrap-anywhere text-muted-foreground">{where}</p>
          {place.address && <p className="text-sm wrap-anywhere text-muted-foreground">{place.address}</p>}
        </div>
        <Button
          iconOnly
          aria-label={t("close")}
          color="secondary"
          variant="ghost"
          onClick={onClose}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>

      <h3 className="mt-4 mb-1.5 text-sm font-semibold text-muted-foreground">{t("inTrip")}</h3>
      {marker.days.length === 0 && links.length === 0 && <p className="text-sm text-muted-foreground">{t("unused")}</p>}
      <ul className="flex flex-col">
        {marker.days.map((entry) => {
          const day = days.find((candidate) => candidate.sectionId === entry.sectionId);

          return day && (
            <li key={entry.sectionId}>
              <Link
                className={`
                  -mx-2 flex min-h-11 items-center gap-2.5 rounded-lg px-2 text-sm outline-none hover:bg-muted focus-visible:ring-2
                  focus-visible:ring-ring
                `}
                href={href(`days/${entry.sectionId}`)}
              >
                <DayColorDisc color={entry.color} number={entry.dayNumber} />
                <span className="min-w-0 flex-1 truncate">
                  {entry.dayNumber === null ? day.title : `${tDay("number", { number: entry.dayNumber })} · ${labelOf(day).title}`}
                </span>
                {entry.order !== null && <span className="shrink-0 text-muted-foreground">{t("stop", { number: entry.order })}</span>}
              </Link>
            </li>
          );
        })}
        {links.map((link) => (
          <li key={link.href}>
            <Link
              className={`
                -mx-2 flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-brand-text outline-none hover:bg-muted
                focus-visible:ring-2 focus-visible:ring-ring
              `}
              href={link.href}
            >
              <span className="min-w-0 truncate">{link.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      {/* Pins at one spot hide each other on the map, so the others are reached from here. */}
      {stacked.length > 0 && (
        <>
          <h3 className="mt-3 mb-1.5 text-sm font-semibold text-muted-foreground">{t("alsoHere")}</h3>
          <ul className="flex flex-col">
            {stacked.map((other) => {
              const OtherIcon = PLACE_KIND_ICONS[other.place.kind];

              return (
                <li key={other.id}>
                  <button
                    className={`
                      -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 text-start text-sm outline-none
                      hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring
                    `}
                    type="button"
                    onClick={() => onSelect(other.id)}
                  >
                    <OtherIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 truncate">{other.place.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <ExternalLink
        className="mt-2"
        href={mapsLinkFor({ googlePlaceId: place.googlePlaceId, mapsUrl: place.mapsUrl, query: place.address ?? place.name })}
      >
        {t("openInMaps")}
      </ExternalLink>
      {onMove && (
        <div className="mt-3">
          <Button color="secondary" size="sm" variant="outline" onClick={onMove}>
            <MoveIcon aria-hidden="true" />
            {t("move")}
          </Button>
        </div>
      )}
    </section>
  );
}

/** The notice in place of a map that can't be shown. `onRetry`: only when trying again could help. */
function MapUnavailable({ onRetry }: { onRetry?: () => void }) {
  const t = useText("trips.trip.guides.map");

  return (
    <GuideEmpty>
      {t("unavailable")}
      <span className="mt-1 block text-sm">{t("unavailableHint")}</span>
      {onRetry && (
        <span className="mt-3 block">
          <Button color="secondary" size="sm" variant="outline" onClick={onRetry}>{t("tryAgain")}</Button>
        </span>
      )}
    </GuideEmpty>
  );
}

/**
 * In the map's place until there is a map to draw: the "Show map" button
 * where the map waits to be asked for (every map shown is one counted load),
 * a placeholder while the server is asked, and the notice when the
 * application's daily cap on map loads is reached.
 */
function MapNotOpen({ onOpen, status }: { status: Exclude<MapOpening["status"], "open" | "unconfigured">, onOpen: () => void }) {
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

/** While something is being placed, tapping another pin does nothing. */
const ignoreMarker = () => undefined;

/**
 * The trip on a map: every place with a location, coloured by day and
 * numbered in visiting order, drives as lines, a day legend that filters,
 * and a card for the chosen place linking back into the trip. The features
 * come from `getMapFeatures` on the viewer's own trip, so a share-link
 * viewer's map holds only what their trip holds.
 *
 * Planners in Plan also place things by hand: "Move pin" on a card, or
 * "Place on map" in the list of what has no location yet, then a tap on the
 * map (and a drag to adjust) and Save (see `placeOnMapChanges`).
 */
export function MapView() {
  const t = useText("trips.trip.guides.map");
  const { days, model } = useTripContext();
  const { trip } = model;
  const isEditing = useCanEdit();
  // Planners also see places nothing uses yet, to place and use them.
  const includeUnusedPlaces = canEdit(model);
  const { resolvedTheme } = useTheme();
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The pins drawn on one spot when one of them was tapped, the tapped one included.
  const [stackIds, setStackIds] = useState<string[]>([]);
  const cardRef = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState<MapUnavailableReason | null>(null);
  const configured = useMapConfigured();
  const { open: openMap, opening } = useOpenMap();
  const canLookUp = useMapSettings()?.lookups === true;

  useKeepPlacesFresh(isEditing && canLookUp && trip.places.some((place) => place.coordinateSource === "google_places" && place.coordinates));
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [newPlaceId, setNewPlaceId] = useState(() => crypto.randomUUID());
  const mapRef = useRef<HTMLDivElement>(null);
  const { isSaving, save } = useSaveTripChanges();
  const versionOf = useRecordVersion();

  const all = useMemo(() => getMapFeatures(trip, { kind: "trip" }, { includeUnusedPlaces }), [includeUnusedPlaces, trip]);
  const legendDays = useMemo(
    () => days.filter((day) => all.markers.some((marker) => marker.days.some((entry) => entry.sectionId === day.sectionId))),
    [all, days],
  );
  // A day that left the map (deleted, or its places moved) falls back to all days.
  const activeDay = legendDays.some((day) => day.sectionId === dayFilter) ? dayFilter : null;
  const shown = useMemo(() => (activeDay ? getMapFeatures(trip, { kind: "day", sectionId: activeDay }) : all), [activeDay, all, trip]);
  // While something is being placed the map is for picking its spot: no card, and pins don't open one.
  const selected = placing ? null : shown.markers.find((marker) => marker.id === selectedId) ?? null;
  const stacked = shown.markers.filter((marker) => marker.id !== selectedId && stackIds.includes(marker.id));

  const pins = useMemo<MapCanvasMarker[]>(() => shown.markers.map((marker, index) => {
    const pin = describePin(marker);
    const isSelected = marker.id === selectedId;
    const label = pin.variant === "stay"
      ? t("marker.hotel", { name: marker.place.name })
      : pin.label === null ? marker.place.name : t("marker.numbered", { name: marker.place.name, number: pin.label });

    return {
      content: <MapPinView kind={marker.place.kind} pin={pin} selected={isSelected} />,
      id: marker.id,
      label,
      position: marker.position,
      // Earlier stops over later ones, numbered pins over the small unnumbered ones.
      zIndex: isSelected ? SELECTED_Z : (pin.label === null ? 0 : shown.markers.length) + shown.markers.length - index,
    };
  }), [selectedId, shown, t]);
  // A pin being moved leaves its old spot; the spot picked so far wears the placing pin.
  const markers = useMemo<MapCanvasMarker[]>(() => (placing
    ? [
      ...pins.filter((pin) => placing.target.type !== "place" || pin.id !== placing.target.placeId),
      ...(placing.position
        ? [{
          content: <PlacingPinView />,
          draggable: true,
          id: PLACING_ID,
          label: t("placing.pin", { name: placing.target.name }),
          position: placing.position,
          zIndex: SELECTED_Z + 1,
        }]
        : []),
    ]
    : pins), [pins, placing, t]);

  const routes = useMemo<MapCanvasRoute[]>(() => shown.routes.map((route) => ({
    color: route.color,
    dashed: !route.polyline,
    encodedPolyline: route.polyline,
    id: route.drivingPlanId,
    path: route.path,
  })), [shown]);

  const deselect = useCallback(() => setSelectedId(null), []);
  const selectMarker = useCallback((id: string, stackedIds: string[]) => {
    setSelectedId(id);
    setStackIds([id, ...stackedIds]);
  }, []);
  const missingCount = all.missing.length;

  const startPlacing = (target: PlacingTarget, position: MapPosition | null = null) => {
    setPlacing({ found: null, position, target });
    // Placing needs the map: asking to place something is asking for the map.
    openMap();
    // The list is below the map; bring the map back into view to pick the spot.
    mapRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  };
  const pickSpot = useCallback((position: MapPosition) => {
    setPlacing((current) => current && { ...current, found: null, position });
    setSelectedId(null);
  }, []);
  const dropPin = useCallback((id: string, position: MapPosition) => {
    if (id === PLACING_ID) {
      setPlacing((current) => current && { ...current, found: null, position });
    }
  }, []);
  const showFound = useCallback((found: LocatedPlace) => {
    setPlacing((current) => current && { ...current, found, position: found.position });
  }, []);
  const savePlacing = async () => {
    if (!placing?.position) {
      return;
    }

    const changes = placeOnMapChanges({
      found: placing.found ?? undefined, newPlaceId, position: placing.position, target: placing.target, trip, versionOf,
    });

    if (await save(changes, { toastOnError: "save" })) {
      setPlacing(null);
      setNewPlaceId(crypto.randomUUID());
    }
  };
  /*
   * Everything a lookup found. Places first, so a record at the same Google
   * place as one of them (the hotel and its check-in entry, say) is linked
   * to it instead of getting a pin of its own on the same spot.
   */
  const saveFound = async (found: FoundLocation[]) => {
    const placeAt = new Map(trip.places.flatMap((place) => (
      place.googlePlaceId && place.coordinates ? [[place.googlePlaceId, place.id] as const] : []
    )));
    let created = 0;
    // What an earlier, partly failed save already placed is not placed again.
    const stillMissing = new Set(all.missing.map(missingKey));
    const wanted = found.filter((entry) => stillMissing.has(entry.key))
      .sort((a, b) => Number(b.target.type === "place") - Number(a.target.type === "place"));
    const changes = wanted.flatMap((entry) => {
      const { googlePlaceId } = entry.found;
      const linkTo = entry.target.type === "place" ? undefined : placeAt.get(googlePlaceId);
      const placeId = entry.target.type === "place" ? entry.target.placeId : linkTo ?? crypto.randomUUID();
      const built = placeOnMapChanges({
        found: entry.found,
        linkTo,
        newPlaceId: placeId,
        position: entry.found.position,
        sortOrder: trip.places.length + created,
        target: entry.target,
        trip,
        versionOf,
      });

      if (built.length > 0 && !placeAt.has(googlePlaceId)) {
        placeAt.set(googlePlaceId, placeId);
      }

      created += built.some((change) => change.entity === "place" && change.op === "create") ? 1 : 0;

      return built;
    });

    // A drive whose start and end were both found is one record changed twice: as one change, or the second is
    // stale. The one change sits where the later of the two was, after both of the places it names are created.
    const lastUpdate = new Map<string, number>();

    changes.forEach((change, index) => {
      if (change.op === "update" && "id" in change) {
        lastUpdate.set(`${change.entity}:${change.id}`, index);
      }
    });

    const fieldsOf = new Map<string, object>();
    const merged = changes.flatMap((change, index): TripChange[] => {
      if (change.op !== "update" || !("id" in change) || !("fields" in change)) {
        return [change];
      }

      const key = `${change.entity}:${change.id}`;
      const fields = { ...fieldsOf.get(key), ...change.fields };

      fieldsOf.set(key, fields);

      return lastUpdate.get(key) === index ? [{ ...change, fields } as TripChange] : [];
    });

    // A long list is saved in parts, each inside the size of one change set. A place is always created before
    // the change that names it, so a part never needs a later one.
    for (let start = 0; start < merged.length; start += SAVE_CHUNK) {
      const end = Math.min(start + SAVE_CHUNK, merged.length);

      if (!await save(merged.slice(start, end), { toastOnError: "save" })) {
        return false;
      }
    }

    return true;
  };
  // Planners can place things on an empty map; everyone else is told there is nothing on it yet.
  const canPlace = isEditing && missingCount > 0;

  return (
    <GuidePage description={t("description")} icon={MapPinnedIcon} title={t("title")}>
      {/* Above the switch below: a map library can throw while its map is being removed (see `MapErrorBoundary`). */}
      <MapErrorBoundary fallback={<MapUnavailable />}>
        {unavailable || !configured
        // A failed load may pass (no connection); a refused key or a spent quota fails again at once.
          ? <MapUnavailable onRetry={unavailable === "failed" ? () => setUnavailable(null) : undefined} />
          : all.markers.length === 0 && !canPlace && !placing
            ? <GuideEmpty>{t("empty")}</GuideEmpty>
            : (
              <>
                {legendDays.length > 0 && (
                  <DayLegend
                    active={activeDay}
                    days={legendDays}
                    onChange={(sectionId) => {
                      setDayFilter(sectionId);
                      setSelectedId(null);
                    }}
                  />
                )}
                {placing && (
                  <PlacingBar
                    // A fresh search for each thing placed.
                    key={JSON.stringify(placing.target)}
                    hasSpot={placing.position !== null}
                    isFound={placing.found !== null}
                    isSaving={isSaving}
                    name={placing.target.name}
                    onCancel={() => setPlacing(null)}
                    onFound={canLookUp ? showFound : undefined}
                    onSave={() => void savePlacing()}
                  />
                )}
                <div ref={mapRef} className="relative scroll-mt-20">
                  {/* On a phone the map ends above the tab bar without scrolling; from `sm` it takes most of the window. */}
                  <div
                    aria-label={t("canvas")}
                    className="h-[max(20rem,calc(100svh-29rem))] overflow-hidden rounded-2xl border border-border bg-muted sm:h-[min(65svh,40rem)]"
                    role="region"
                  >
                    {opening.status === "open"
                      ? (
                        <MapAccessProvider value={opening.access}>
                          <TripMapCanvas
                            // The filter only: a place added or removed must not move the view (see `MapCanvasProps.fitKey`).
                            fitKey={activeDay ?? "all"}
                            focus={placing?.found?.position ?? null}
                            markers={markers}
                            overlay={cardRef}
                            routes={routes}
                            selectedId={selected?.id ?? null}
                            theme={resolvedTheme === "dark" ? "dark" : "light"}
                            onBackgroundClick={pickSpot}
                            onMarkerClick={placing ? ignoreMarker : selectMarker}
                            onMarkerDragEnd={dropPin}
                            onUnavailable={setUnavailable}
                          />
                        </MapAccessProvider>
                      )
                      : opening.status !== "unconfigured" && <MapNotOpen status={opening.status} onOpen={openMap} />}
                  </div>
                  {/*
                  Over the map, so the card is in view where the pin was tapped: along the top on phones, a corner card from `sm`.
                  The top, because Google's logo and credits along the bottom edge have to stay visible; the map moves the
                  chosen pin out from under it.
                */}
                  {selected && (
                    <div
                      ref={cardRef}
                      className={`
                      absolute inset-x-2 top-2 z-10 max-h-[60%] overflow-y-auto rounded-2xl shadow-lg sm:inset-x-auto sm:inset-s-3 sm:top-3
                      sm:max-h-[calc(100%-4.5rem)] sm:w-96
                    `}
                    >
                      <PlaceCard
                        days={days}
                        marker={selected}
                        stacked={stacked}
                        trip={trip}
                        onClose={deselect}
                        onMove={isEditing
                          ? () => startPlacing({ name: selected.place.name, placeId: selected.id, type: "place" }, selected.position)
                          : undefined}
                        onSelect={setSelectedId}
                      />
                    </div>
                  )}
                </div>
              </>
            )}
      </MapErrorBoundary>
      {canPlace && (unavailable || !configured
        ? <p className="text-sm text-muted-foreground">{t("missing", { count: missingCount })}</p>
        : <MissingLocations disabled={placing !== null || isSaving} missing={all.missing} onPlace={startPlacing} onSaveFound={canLookUp ? saveFound : undefined} />)}
    </GuidePage>
  );
}

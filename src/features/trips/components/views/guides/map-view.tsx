"use client";

import { MapPinnedIcon, XIcon } from "lucide-react";
import { useTheme } from "next-themes";
import {
  useCallback, useMemo, useRef, useState
} from "react";

import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { getMapFeatures } from "../../../domain/map-features";
import { describePin, markerLinks } from "../../../domain/map-pins";
import { mapsLinkFor } from "../../../domain/maps-url";
import { MapErrorBoundary } from "../../map/map-error-boundary";
import { DayColorDisc, MapPinView, PLACE_KIND_ICONS } from "../../map/map-pin";
import { TripMapCanvas, useMapConfigured } from "../../map/trip-map-canvas";
import { canEdit, useCanEdit, useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { ExternalLink } from "../day/day-parts";
import { useDayLabel } from "../use-day-label";

import { GuideEmpty, GuidePage } from "./guide-page";

import type { MapMarker } from "../../../domain/map-features";
import type { MapMarkerLink } from "../../../domain/map-pins";
import type { TripDay, TripView } from "../../../domain/trip-days";
import type { MapCanvasMarker, MapCanvasRoute, MapUnavailableReason } from "../../map/map-canvas";

const CHIP = `
  touch-target relative inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card py-1 ps-1.5 pe-3 text-sm
  font-medium whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring
  motion-reduce:transition-none
`;

const CHIP_ON = "border-transparent bg-brand-subtle text-foreground";

/** Above every other pin, so the chosen one is never hidden. */
const SELECTED_Z = 1000;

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
  days, marker, onClose, onSelect, stacked, trip,
}: { marker: MapMarker, stacked: MapMarker[], days: TripDay[], trip: TripView, onClose: () => void, onSelect: (id: string) => void }) {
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
 * The trip on a map: every place with a location, coloured by day and
 * numbered in visiting order, drives as lines, a day legend that filters,
 * and a card for the chosen place linking back into the trip. The features
 * come from `getMapFeatures` on the viewer's own trip, so a share-link
 * viewer's map holds only what their trip holds.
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

  const all = useMemo(() => getMapFeatures(trip, { kind: "trip" }, { includeUnusedPlaces }), [includeUnusedPlaces, trip]);
  const legendDays = useMemo(
    () => days.filter((day) => all.markers.some((marker) => marker.days.some((entry) => entry.sectionId === day.sectionId))),
    [all, days],
  );
  // A day that left the map (deleted, or its places moved) falls back to all days.
  const activeDay = legendDays.some((day) => day.sectionId === dayFilter) ? dayFilter : null;
  const shown = useMemo(() => (activeDay ? getMapFeatures(trip, { kind: "day", sectionId: activeDay }) : all), [activeDay, all, trip]);
  const selected = shown.markers.find((marker) => marker.id === selectedId) ?? null;
  const stacked = shown.markers.filter((marker) => marker.id !== selectedId && stackIds.includes(marker.id));

  const markers = useMemo<MapCanvasMarker[]>(() => shown.markers.map((marker, index) => {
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

  return (
    <GuidePage description={t("description")} icon={MapPinnedIcon} title={t("title")}>
      {/* Above the switch below: a map library can throw while its map is being removed (see `MapErrorBoundary`). */}
      <MapErrorBoundary fallback={<MapUnavailable />}>
        {unavailable || !configured
        // A failed load may pass (no connection); a refused key or a spent quota fails again at once.
          ? <MapUnavailable onRetry={unavailable === "failed" ? () => setUnavailable(null) : undefined} />
          : all.markers.length === 0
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
                <div className="relative">
                  {/* On a phone the map ends above the tab bar without scrolling; from `sm` it takes most of the window. */}
                  <div
                    aria-label={t("canvas")}
                    className="h-[max(20rem,calc(100svh-29rem))] overflow-hidden rounded-2xl border border-border bg-muted sm:h-[min(65svh,40rem)]"
                    role="region"
                  >
                    <TripMapCanvas
                    // The filter only: a place added or removed must not move the view (see `MapCanvasProps.fitKey`).
                      fitKey={activeDay ?? "all"}
                      markers={markers}
                      overlay={cardRef}
                      routes={routes}
                      selectedId={selected?.id ?? null}
                      theme={resolvedTheme === "dark" ? "dark" : "light"}
                      onBackgroundClick={deselect}
                      onMarkerClick={selectMarker}
                      onUnavailable={setUnavailable}
                    />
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
                        onSelect={setSelectedId}
                      />
                    </div>
                  )}
                </div>
              </>
            )}
      </MapErrorBoundary>
      {isEditing && missingCount > 0 && <p className="text-sm text-muted-foreground">{t("missing", { count: missingCount })}</p>}
    </GuidePage>
  );
}

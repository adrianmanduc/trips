import type { MapMarker } from "./map-features";

/**
 * How a marker is drawn, whatever map draws it:
 * - `visit`: a numbered stop of a day (a sight, a venue, a drive's stop);
 * - `option`: one of several options of a meal slot (hollow, sharing its slot's number);
 * - `stay`: a hotel (neutral, no number: it spans days);
 * - `support`: part of a day without being a visit (parking, a rental depot, a drive's start or end);
 * - `unused`: a place no day uses.
 */
export type MapPinVariant = "visit" | "option" | "stay" | "support" | "unused";

export type MapPin = {
  variant: MapPinVariant,
  /** The place's number in its (first) day's visiting order; null when it carries none. */
  label: number | null,
  /** The day colours it wears (1 … DAY_COLOR_COUNT), in trip order without repeats; empty: neutral. */
  colors: number[],
  /** A must-see of its day. */
  mustSee: boolean,
  /** Only an optional stop of a drive. */
  optional: boolean
};

/** How to draw a marker: shape, number and colours from the days and records that use its place. */
export function describePin(marker: MapMarker): MapPin {
  const items = marker.uses.filter((use) => use.type === "item");
  const stops = marker.uses.filter((use) => use.type === "stop");
  const numbered = marker.days.find((day) => day.order !== null);
  const colors = [...new Set(marker.days.flatMap((day) => day.color ?? []))];
  const variant: MapPinVariant = marker.stay
    ? "stay"
    : marker.uses.length === 0
      ? "unused"
      : !numbered
        ? "support"
        : items.length > 0 && stops.length === 0 && items.every((use) => use.option)
          ? "option"
          : "visit";

  return {
    // A hotel stays neutral: it belongs to every night spent there, not to one day's colour.
    colors: variant === "stay" ? [] : colors,
    label: variant === "visit" || variant === "option" ? numbered?.order ?? null : null,
    mustSee: items.some((use) => use.priority === "must"),
    optional: items.length === 0 && stops.length > 0 && stops.every((use) => use.optional),
    variant,
  };
}

/** A trip page a marker's place card links to. */
export type MapMarkerLink =
  | { type: "day", sectionId: string }
  | { type: "hotel", accommodationId: string }
  | { type: "drive", drivingPlanId: string }
  | { type: "rental", carRentalId: string }
  | { type: "restaurants" };

const linkKey = (link: MapMarkerLink) => Object.values(link).join(":");

/**
 * Where a marker's place is used in the trip, as links without repeats: the
 * days whose timeline or parking uses it, its hotel, its drives and rental
 * cars, and the Restaurants guide for a restaurant or café.
 */
export function markerLinks(marker: MapMarker): MapMarkerLink[] {
  const links: MapMarkerLink[] = marker.uses.flatMap((use): MapMarkerLink[] => {
    switch (use.type) {
      case "item":
      case "parking":
        return use.sectionIds.map((sectionId) => ({ sectionId, type: "day" }));
      case "stay":
        return [{ accommodationId: use.accommodationId, type: "hotel" }];
      case "stop":
      case "routeEnd":
        return [{ drivingPlanId: use.drivingPlanId, type: "drive" }];
      case "carRental":
        return [{ carRentalId: use.carRentalId, type: "rental" }];
      default:
        return [];
    }
  });

  if (marker.place.kind === "restaurant" || marker.place.kind === "cafe") {
    links.push({ type: "restaurants" });
  }

  const seen = new Set<string>();

  return links.filter((link) => {
    const key = linkKey(link);

    return seen.has(key) ? false : Boolean(seen.add(key));
  });
}

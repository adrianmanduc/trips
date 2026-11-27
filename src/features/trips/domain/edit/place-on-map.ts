import { TEXT_LIMITS } from "../../schema/limits";

import { createChange, updateChange } from "./record-changes";

import type { TripChange } from "../../schema/trip-changes";
import type { MapMissing, MapPosition } from "../map-features";
import type { TripView } from "../trip-days";

type Place = TripView["places"][number];
type Item = TripView["sections"][number]["items"][number];

/**
 * What is being given a spot on the map: a place (new to the map, or its pin
 * moved), or a record that names a location but has no place yet (a hotel, a
 * drive's stop, start or end, a timeline entry).
 */
export type PlacingTarget =
  | { type: "place", placeId: string, name: string }
  | Exclude<MapMissing, { type: "place" }>;

/** About 10 cm: finer than a tap or a drag can aim. */
const DECIMALS = 6;

const round = (value: number) => Number(value.toFixed(DECIMALS));

/** A timeline entry's kind of place. */
const ITEM_PLACE_KINDS: Record<Item["type"], Place["kind"]> = {
  activity: "attraction",
  drive: "stop",
  flight: "airport",
  lodging: "lodging",
  meal: "restaurant",
  note: "other",
  venue: "attraction",
};

type PlaceOnMapInput = {
  trip: TripView,
  target: PlacingTarget,
  position: MapPosition,
  /**
   * What a Google lookup found, when the spot is exactly where it said: the
   * place then keeps Google's id for it, and its coordinates count as
   * Google's (`google_places`), which may be kept for 30 days at most. A spot
   * picked or adjusted by hand is the person's own and leaves this out.
   */
  found?: { googlePlaceId: string, address?: string },
  /**
   * An existing place (or one created earlier in the same save) that is this
   * very spot: the record is linked to it and no place is created. Two
   * records at one Google place share one pin.
   */
  linkTo?: string,
  /** Where a created place goes in the trip's list; after the last one by default. */
  sortOrder?: number,
  /** The id of the place to create when the target has none. */
  newPlaceId: string,
  /** A record's version, for the concurrent-edit check (members only). */
  versionOf: (id: string) => number | undefined
};

/**
 * The changes that put `target` at `position`, as one change set. A place
 * gets the spot as its own (`manual`) coordinates. A record without a place
 * gets a new place there, named after it, and is linked to it; the place is
 * created first so the link can point at it. Nothing when the record has gone.
 */
export function placeOnMapChanges({
  found, linkTo, newPlaceId, position, sortOrder, target, trip, versionOf,
}: PlaceOnMapInput): TripChange[] {
  const linkedId = linkTo ?? newPlaceId;
  const pin = {
    coordinateSource: found ? "google_places" as const : "manual" as const,
    lat: round(position.lat),
    lng: round(position.lng),
    ...(found ? { googlePlaceId: found.googlePlaceId.slice(0, TEXT_LIMITS.medium) } : {}),
  };
  const foundAddress = found?.address?.trim().slice(0, TEXT_LIMITS.location) || undefined;

  if (target.type === "place") {
    const place = trip.places.find((candidate) => candidate.id === target.placeId);

    // The address the planner wrote stays; Google's fills an empty one.
    return place
      ? [updateChange("place", place.id, { ...pin, ...(foundAddress && !place.address ? { address: foundAddress } : {}) }, versionOf(place.id))]
      : [];
  }

  const newPlace = (name: string, kind: Place["kind"], more: { address?: string, googlePlaceId?: string } = {}): TripChange[] => (linkTo
    ? []
    : [createChange("place", newPlaceId, {
      ...pin,
      kind,
      name: name.trim().slice(0, TEXT_LIMITS.title),
      sortOrder: sortOrder ?? trip.places.length,
      ...(more.address ?? foundAddress ? { address: more.address ?? foundAddress } : {}),
      ...(!found && more.googlePlaceId ? { googlePlaceId: more.googlePlaceId } : {}),
    })]);

  switch (target.type) {
    case "stay": {
      const stay = trip.accommodations.find((candidate) => candidate.id === target.accommodationId);

      return stay
        ? [
          ...newPlace(stay.name, "lodging", { address: stay.address }),
          updateChange("accommodation", stay.id, { placeId: linkedId }, versionOf(stay.id)),
        ]
        : [];
    }
    case "stop": {
      const stop = trip.drivingPlans.find((plan) => plan.id === target.drivingPlanId)?.stops.find((candidate) => candidate.id === target.stopId);

      return stop
        ? [...newPlace(stop.label, "stop"), updateChange("drivingStop", stop.id, { placeId: linkedId }, versionOf(stop.id))]
        : [];
    }
    case "routeEnd": {
      const plan = trip.drivingPlans.find((candidate) => candidate.id === target.drivingPlanId);
      const text = plan?.[target.end]?.text;

      return plan && text
        ? [
          ...newPlace(text, "other"),
          updateChange("drivingPlan", plan.id, target.end === "origin" ? { originPlaceId: linkedId } : { destinationPlaceId: linkedId }, versionOf(plan.id)),
        ]
        : [];
    }
    case "item": {
      const item = trip.sections.find((section) => section.id === target.sectionId)?.items.find((candidate) => candidate.id === target.itemId);

      return item
        ? [
          ...newPlace(item.title, ITEM_PLACE_KINDS[item.type], { address: item.location, googlePlaceId: item.googlePlaceId }),
          {
            entity: "itemPlace", itemId: item.id, op: "link", placeId: linkedId, sortOrder: 0,
          },
        ]
        : [];
    }
    default:
      return [];
  }
}

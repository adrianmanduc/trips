import { describeTripDays } from "./trip-days";

import type { TripView } from "./trip-days";

type Section = TripView["sections"][number];
type Item = Section["items"][number];
type Place = TripView["places"][number];
type Plan = TripView["drivingPlans"][number];
type Rental = TripView["carRentals"][number];
type Stay = TripView["accommodations"][number];

export type MapPosition = { lat: number, lng: number };

/** Which part of the trip a map shows. */
export type MapScope =
  | { kind: "trip" }
  | { kind: "day", sectionId: string }
  | { kind: "guide", guide: "hotels" | "driving" | "restaurants" };

/**
 * One reason a place is on the map: the record that uses it, so a marker can
 * link to its timeline entry, hotel, drive, parking or rental car.
 * `sectionIds` are the days that record belongs to (none when no day uses it).
 */
export type MapMarkerUse = { sectionIds: string[] } & (
  | { type: "item", itemId: string, itemType: Item["type"], /** One of several options of a meal slot. */ option: boolean, priority: Item["priority"] | null }
  | { type: "stay", accommodationId: string }
  | { type: "stop", drivingPlanId: string, stopId: string, optional: boolean }
  | { type: "routeEnd", drivingPlanId: string, end: "origin" | "destination" }
  | { type: "parking" }
  | { type: "carRental", carRentalId: string, end: "pickUp" | "dropOff" }
);

/** A day a marker belongs to. */
export type MapMarkerDay = {
  sectionId: string,
  /** 1 … DAY_COLOR_COUNT; null for an undated section, which stays neutral. */
  color: number | null,
  dayNumber: number | null,
  /** The place's number in that day's visiting order; null when it is not a visit (the hotel, parking, a route end). */
  order: number | null
};

export type MapMarker = {
  /** The place's id: one marker per place, however many records use it. */
  id: string,
  place: Place,
  position: MapPosition,
  /** In trip order; empty for a place no day uses. */
  days: MapMarkerDay[],
  /** A hotel is at this place. */
  stay: boolean,
  /**
   * The view is fitted to include it. False for an airport the trip only flies
   * through, on the whole-trip map: the line to it is drawn, but the view
   * frames where the trip is on the ground. A day's map frames everything.
   */
  frame: boolean,
  uses: MapMarkerUse[]
};

/** A drive (its start, stops and end), or a flight (a timeline entry's airports, in order). */
export type MapRoute = ({ kind: "drive", drivingPlanId: string } | { kind: "flight", itemId: string }) & {
  /** Unique among the routes. */
  id: string,
  sectionIds: string[],
  /** The colour of the first day that drives it (a drive), or of its day (a flight). */
  color: number | null,
  /** The stored road route (encoded polyline), when one was fetched. */
  polyline: string | null,
  /** Start, stops and end that have coordinates, in order: a straight-line fallback. */
  path: MapPosition[],
  /** False when the start, the end or a stop is missing from `path`. */
  complete: boolean
};

/** Something that belongs on the map but can't be drawn yet. */
export type MapMissing =
  /** A place without coordinates. `canLookUp`: it has a Google place id or a Maps link to find them with. */
  | { type: "place", placeId: string, name: string, canLookUp: boolean }
  /** A record that names a location but is linked to no place. */
  | { type: "item", sectionId: string, itemId: string, name: string }
  | { type: "stay", accommodationId: string, name: string }
  | { type: "stop", drivingPlanId: string, stopId: string, name: string }
  | { type: "routeEnd", drivingPlanId: string, end: "origin" | "destination", name: string };

export type MapFeatures = {
  markers: MapMarker[],
  routes: MapRoute[],
  missing: MapMissing[]
};

export type MapFeatureOptions = {
  /**
   * Also show places nothing in the trip uses, whatever their kind. Planners
   * only: other viewers see unused restaurants and cafés (as on the
   * Restaurants page) and nothing else that no record uses.
   */
  includeUnusedPlaces?: boolean
};

type Group = "timeline" | "stay" | "driving";
type Found = { group: Group, placeId: string, use: MapMarkerUse };
type Unplaced = { group: Group, sectionIds: string[], missing: MapMissing };

const EATING_KINDS: ReadonlySet<Place["kind"]> = new Set(["restaurant", "cafe"]);

const isEatingPlace = (place: Place) => EATING_KINDS.has(place.kind);

function inScope(scope: MapScope, group: Group, sectionIds: string[], place: Place | undefined): boolean {
  if (scope.kind === "day") {
    return sectionIds.includes(scope.sectionId);
  }

  if (scope.kind === "guide") {
    return scope.guide === "restaurants"
      ? Boolean(place && isEatingPlace(place))
      : group === (scope.guide === "hotels" ? "stay" : "driving");
  }

  return true;
}

/**
 * What a map of the trip draws: one marker per place with coordinates, each
 * with the days and records that use it; a route per drive; and what is still
 * missing a location. Pure, and works on the complete trip and the shareable
 * view alike, so a map can only show what its viewer's trip contains.
 *
 * A day's visiting order numbers the places of its timeline entries from 1,
 * in timeline order. The options of a meal slot share one number. A drive's
 * stops are numbered where its timeline entry sits, or after the timeline
 * when no entry names the drive. A place visited twice in a day keeps its
 * first number. Hotels, parking, rental depots and a drive's start and end
 * are not visits and carry no number. Places without coordinates still count,
 * so numbers don't shift as locations are filled in.
 *
 * Without a rental car (`rentsCar` off) drives, parking and rentals are left
 * out, as on the day pages.
 */
export function getMapFeatures(trip: TripView, scope: MapScope = { kind: "trip" }, options: MapFeatureOptions = {}): MapFeatures {
  const sections = trip.sections as Section[];
  const placesById = new Map(trip.places.map((place) => [place.id, place]));
  const days = describeTripDays(trip, { state: "undated" });
  const dayIndex = new Map(days.map((day, index) => [day.sectionId, index]));
  const driving = trip.rentsCar;
  const plans: Plan[] = driving ? trip.drivingPlans : [];

  const found: Found[] = [];
  const unplaced: Unplaced[] = [];
  /** sectionId → placeId → number in that day's visiting order. */
  const orders = new Map<string, Map<string, number>>();
  /** Flights with two or more airports: a line from one to the next. */
  const flights: { itemId: string, sectionId: string, placeIds: string[] }[] = [];
  const planSections = new Map<string, string[]>(plans.map((plan) => [plan.id, []]));

  for (const section of sections) {
    const order = new Map<string, number>();
    const drivenHere = new Set<string>();
    let visits = 0;

    const visit = (placeIds: string[]) => {
      const fresh = placeIds.filter((placeId) => placesById.has(placeId) && !order.has(placeId));

      if (fresh.length > 0) {
        visits += 1;
        fresh.forEach((placeId) => order.set(placeId, visits));
      }
    };

    const drive = (planId: string | undefined) => {
      const plan = planId ? plans.find((candidate) => candidate.id === planId) : undefined;

      if (plan && !drivenHere.has(plan.id)) {
        drivenHere.add(plan.id);
        planSections.get(plan.id)?.push(section.id);
        plan.stops.forEach((stop) => visit(stop.placeId ? [stop.placeId] : []));
      }
    };

    for (const item of section.items) {
      // An airport is passed through, not visited: like a hotel, it carries no number.
      if (item.type === "flight") {
        if (item.placeIds.length >= 2) {
          flights.push({ itemId: item.id, placeIds: item.placeIds, sectionId: section.id });
        }
      } else {
        visit(item.placeIds);
      }

      for (const placeId of item.placeIds) {
        found.push({
          group: "timeline",
          placeId,
          use: {
            itemId: item.id, itemType: item.type, option: item.placeIds.length > 1, priority: item.priority ?? null, sectionIds: [section.id], type: "item",
          },
        });
      }

      // An entry that names a location but has no place; hotel and drive entries are placed through their records.
      if (item.placeIds.length === 0 && !item.accommodationId && !item.drivingPlanId && (item.location || item.googlePlaceId)) {
        unplaced.push({
          group: "timeline",
          missing: {
            itemId: item.id, name: item.title, sectionId: section.id, type: "item",
          },
          sectionIds: [section.id],
        });
      }

      drive(item.drivingPlanId);
    }

    drive(section.drivingPlanId);

    if (driving && section.parkingPlaceId) {
      found.push({ group: "driving", placeId: section.parkingPlaceId, use: { sectionIds: [section.id], type: "parking" } });
    }

    orders.set(section.id, order);
  }

  for (const stay of trip.accommodations as Stay[]) {
    const sectionIds = sections.filter((section) => section.accommodationId === stay.id).map((section) => section.id);

    if (stay.placeId) {
      found.push({ group: "stay", placeId: stay.placeId, use: { accommodationId: stay.id, sectionIds, type: "stay" } });
    } else {
      unplaced.push({ group: "stay", missing: { accommodationId: stay.id, name: stay.name, type: "stay" }, sectionIds });
    }
  }

  for (const plan of plans) {
    const sectionIds = planSections.get(plan.id) ?? [];

    for (const end of ["origin", "destination"] as const) {
      const routeEnd = plan[end];

      if (routeEnd?.placeId) {
        found.push({
          group: "driving",
          placeId: routeEnd.placeId,
          use: {
            drivingPlanId: plan.id, end, sectionIds, type: "routeEnd",
          },
        });
      } else if (routeEnd?.text) {
        unplaced.push({
          group: "driving",
          missing: {
            drivingPlanId: plan.id, end, name: routeEnd.text, type: "routeEnd",
          },
          sectionIds,
        });
      }
    }

    for (const stop of plan.stops) {
      if (stop.placeId) {
        found.push({
          group: "driving",
          placeId: stop.placeId,
          use: {
            drivingPlanId: plan.id, optional: stop.optional, sectionIds, stopId: stop.id, type: "stop",
          },
        });
      } else {
        unplaced.push({
          group: "driving",
          missing: {
            drivingPlanId: plan.id, name: stop.label, stopId: stop.id, type: "stop",
          },
          sectionIds,
        });
      }
    }
  }

  for (const rental of driving ? trip.carRentals as Rental[] : []) {
    for (const end of ["pickUp", "dropOff"] as const) {
      const { date, placeId } = rental[end];

      if (placeId) {
        const sectionIds = sections.filter((section) => section.date === date).map((section) => section.id);

        found.push({
          group: "driving",
          placeId,
          use: {
            carRentalId: rental.id, end, sectionIds, type: "carRental",
          },
        });
      }
    }
  }

  // Group what is in scope by place; references to a place the trip doesn't hold are skipped.
  const usesByPlace = new Map<string, MapMarkerUse[]>();

  for (const { group, placeId, use } of found) {
    const place = placesById.get(placeId);

    if (place && inScope(scope, group, use.sectionIds, place)) {
      usesByPlace.set(placeId, [...(usesByPlace.get(placeId) ?? []), use]);
    }
  }

  const usedAnywhere = new Set(found.map((entry) => entry.placeId));
  const showsUnused = scope.kind === "trip" || (scope.kind === "guide" && scope.guide === "restaurants");

  for (const place of showsUnused ? trip.places : []) {
    const allowed = isEatingPlace(place) || (scope.kind === "trip" && options.includeUnusedPlaces);

    if (!usedAnywhere.has(place.id) && allowed) {
      usesByPlace.set(place.id, []);
    }
  }

  const markers: MapMarker[] = [];
  const missing: MapMissing[] = [];

  for (const [placeId, uses] of usesByPlace) {
    const place = placesById.get(placeId) as Place;

    if (!place.coordinates) {
      missing.push({
        canLookUp: Boolean(place.googlePlaceId ?? place.mapsUrl), name: place.name, placeId, type: "place",
      });
      continue;
    }

    const sectionIds = [...new Set(uses.flatMap((use) => use.sectionIds))]
      .filter((sectionId) => dayIndex.has(sectionId) && (scope.kind !== "day" || sectionId === scope.sectionId))
      .sort((a, b) => (dayIndex.get(a) as number) - (dayIndex.get(b) as number));

    markers.push({
      days: sectionIds.map((sectionId) => {
        const day = days[dayIndex.get(sectionId) as number];

        return {
          color: day.color, dayNumber: day.dayNumber, order: orders.get(sectionId)?.get(placeId) ?? null, sectionId,
        };
      }),
      // On the whole trip, a place only flights use is drawn but not framed.
      frame: scope.kind !== "trip" || !uses.every((use) => use.type === "item" && use.itemType === "flight"),
      id: placeId,
      place,
      position: place.coordinates,
      stay: uses.some((use) => use.type === "stay"),
      uses,
    });
  }

  // Trip order: by first day, then visiting order (unnumbered last); places no day uses come last.
  const rank = (marker: MapMarker) => [
    marker.days.length > 0 ? dayIndex.get(marker.days[0].sectionId) as number : Number.MAX_SAFE_INTEGER,
    marker.days[0]?.order ?? Number.MAX_SAFE_INTEGER,
  ];

  markers.sort((a, b) => {
    const [dayA, orderA] = rank(a);
    const [dayB, orderB] = rank(b);

    return dayA - dayB || orderA - orderB;
  });

  for (const entry of unplaced) {
    if (inScope(scope, entry.group, entry.sectionIds, undefined)) {
      missing.push(entry.missing);
    }
  }

  const drawsRoutes = scope.kind !== "guide" || scope.guide === "driving";
  const routes: MapRoute[] = [];

  for (const plan of drawsRoutes ? plans : []) {
    const sectionIds = planSections.get(plan.id) ?? [];

    if (!inScope(scope, "driving", sectionIds, undefined)) {
      continue;
    }

    const points = [plan.origin?.placeId, ...plan.stops.map((stop) => stop.placeId), plan.destination?.placeId]
      .map((placeId) => (placeId ? placesById.get(placeId)?.coordinates : undefined));
    const path = points.filter((point): point is MapPosition => Boolean(point));
    const polyline = plan.routePolyline ?? null;

    if (polyline || path.length >= 2) {
      const firstDay = sectionIds.length > 0 ? days[dayIndex.get(sectionIds[0]) as number] : undefined;

      routes.push({
        color: firstDay?.color ?? null,
        complete: path.length === points.length,
        drivingPlanId: plan.id,
        id: plan.id,
        kind: "drive",
        path,
        polyline,
        sectionIds,
      });
    }
  }

  // Flights belong to the timeline: on the trip and on their day, not on the guides' maps.
  for (const flight of scope.kind === "guide" ? [] : flights) {
    if (!inScope(scope, "timeline", [flight.sectionId], undefined)) {
      continue;
    }

    const points = flight.placeIds.map((placeId) => placesById.get(placeId)?.coordinates);
    const path = points.filter((point): point is MapPosition => Boolean(point));

    if (path.length >= 2) {
      const day = dayIndex.has(flight.sectionId) ? days[dayIndex.get(flight.sectionId) as number] : undefined;

      routes.push({
        color: day?.color ?? null,
        complete: path.length === points.length,
        id: flight.itemId,
        itemId: flight.itemId,
        kind: "flight",
        path,
        polyline: null,
        sectionIds: [flight.sectionId],
      });
    }
  }

  return { markers, missing, routes };
}

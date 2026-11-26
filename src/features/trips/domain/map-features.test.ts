import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { getMapFeatures } from "./map-features";
import { projectShareable } from "./project-trip";

const parsed = tripDocumentSchema.parse(richTripDocument);

/** The rich trip with every place pinned, each at its own spot. */
const trip = {
  ...parsed,
  places: parsed.places.map((place, index) => ({ ...place, coordinates: { lat: -44 - index / 10, lng: 168 + index / 10 } })),
};

const markerIds = (features: ReturnType<typeof getMapFeatures>) => features.markers.map((marker) => marker.id);
const marker = (features: ReturnType<typeof getMapFeatures>, placeId: string) => {
  const match = features.markers.find((candidate) => candidate.id === placeId);

  if (!match) {
    throw new Error(`No marker for ${placeId}`);
  }

  return match;
};

describe("getMapFeatures", () => {
  it("draws one marker per place a record uses, in day and visiting order", () => {
    const features = getMapFeatures(trip);

    // Hill Town is only a weather place: nothing visits it.
    expect(markerIds(features)).toEqual([ids.cafeA, ids.cafeB, ids.cafeC, ids.lookout, ids.carPark, ids.lakeTown]);
  });

  it("numbers a day's visits, with a meal slot's options sharing one number", () => {
    const features = getMapFeatures(trip);
    const order = (placeId: string) => marker(features, placeId).days.map((day) => day.order);

    expect(order(ids.cafeA)).toEqual([1]);
    expect(order(ids.cafeB)).toEqual([1]);
    expect(order(ids.cafeC)).toEqual([1]);
    // The drive's stop follows, where the drive sits on the timeline.
    expect(order(ids.lookout)).toEqual([2]);
    expect(order(ids.carPark)).toEqual([null]);
    expect(marker(features, ids.cafeA).uses).toEqual([
      {
        itemId: ids.lunchSlot, itemType: "meal", option: true, priority: null, sectionIds: [ids.day1], type: "item",
      },
    ]);
  });

  it("gives a marker the colour and number of each day that uses it", () => {
    const lakeTown = marker(getMapFeatures(trip), ids.lakeTown);

    expect(lakeTown.stay).toBe(true);
    expect(lakeTown.days).toEqual([
      {
        color: 1, dayNumber: 1, order: null, sectionId: ids.day1,
      },
      {
        color: 2, dayNumber: 2, order: null, sectionId: ids.day2,
      },
      {
        color: 3, dayNumber: 3, order: null, sectionId: ids.day3,
      },
    ]);
    expect(lakeTown.uses.map((use) => use.type).sort()).toEqual(["carRental", "routeEnd", "stay"]);
  });

  it("keeps the first number of a place visited twice in a day and numbers stops with no timeline entry last", () => {
    const sections = trip.sections.map((section) => (section.id === ids.day1
      ? {
        ...section,
        items: [
          ...section.items.filter((item) => item.id !== ids.drive),
          { ...section.items[1], id: ids.walk, placeIds: [ids.cafeA, ids.hillTown] },
        ],
      }
      : section));
    const features = getMapFeatures({ ...trip, sections });

    expect(marker(features, ids.cafeA).days[0].order).toBe(1);
    expect(marker(features, ids.hillTown).days[0].order).toBe(2);
    expect(marker(features, ids.lookout).days[0].order).toBe(3);
  });

  it("lists what has no location yet", () => {
    const { markers, missing } = getMapFeatures(parsed);

    // Only the lookout is pinned in the fixture.
    expect(markers.map((entry) => entry.id)).toEqual([ids.lookout]);
    expect(missing).toEqual(expect.arrayContaining([
      {
        canLookUp: false, name: "Blue Door Cafe", placeId: ids.cafeA, type: "place",
      },
      {
        itemId: ids.walk, name: "Glow-worm walk", sectionId: ids.ideas, type: "item",
      },
      {
        drivingPlanId: ids.coastDrive, name: "Fruit stand", stopId: ids.stop2, type: "stop",
      },
      {
        drivingPlanId: ids.coastDrive, end: "origin", name: "Airport", type: "routeEnd",
      },
    ]));
    expect(missing.filter((entry) => entry.type === "place")).toHaveLength(5);
  });

  it("says when a place without coordinates can be looked up, and when a hotel has no place", () => {
    const { missing } = getMapFeatures({
      ...parsed,
      accommodations: parsed.accommodations.map(({ placeId: _placeId, ...stay }) => stay),
      places: parsed.places.map((place) => (place.id === ids.cafeA ? { ...place, mapsUrl: "https://www.google.com/maps/search/?api=1&query=Blue+Door" } : place)),
    });

    expect(missing).toContainEqual({
      canLookUp: true, name: "Blue Door Cafe", placeId: ids.cafeA, type: "place",
    });
    expect(missing).toContainEqual({ accommodationId: ids.lodge, name: "Lakeside Lodge", type: "stay" });
  });

  it("draws a drive through its pinned points and says when some are missing", () => {
    expect(getMapFeatures(trip).routes).toEqual([
      {
        color: 1,
        complete: false,
        drivingPlanId: ids.coastDrive,
        path: [marker(getMapFeatures(trip), ids.lookout).position, marker(getMapFeatures(trip), ids.lakeTown).position],
        polyline: null,
        sectionIds: [ids.day1],
      },
    ]);
    // One pinned point is no line.
    expect(getMapFeatures(parsed).routes).toEqual([]);

    const stored = getMapFeatures({ ...parsed, drivingPlans: parsed.drivingPlans.map((plan) => ({ ...plan, routePolyline: "abc" })) });

    expect(stored.routes.map((route) => route.polyline)).toEqual(["abc"]);
  });

  it("narrows to one day", () => {
    const day1 = getMapFeatures(trip, { kind: "day", sectionId: ids.day1 });
    const day2 = getMapFeatures(trip, { kind: "day", sectionId: ids.day2 });

    expect(markerIds(day1)).toHaveLength(6);
    expect(day1.routes).toHaveLength(1);
    expect(day1.missing.map((entry) => entry.type).sort()).toEqual(["routeEnd", "stop"]);

    // Only the hotel, shown as that day's.
    expect(markerIds(day2)).toEqual([ids.lakeTown]);
    expect(day2.markers[0].days.map((day) => day.sectionId)).toEqual([ids.day2]);
    expect(day2.markers[0].uses.map((use) => use.type)).toEqual(["stay"]);
    expect(day2.routes).toEqual([]);
  });

  it("narrows to a guide", () => {
    const hotels = getMapFeatures(trip, { guide: "hotels", kind: "guide" });
    const drivingGuide = getMapFeatures(trip, { guide: "driving", kind: "guide" });
    const restaurants = getMapFeatures(trip, { guide: "restaurants", kind: "guide" });

    expect(markerIds(hotels)).toEqual([ids.lakeTown]);
    expect(hotels.routes).toEqual([]);

    expect(markerIds(drivingGuide).sort()).toEqual([ids.lookout, ids.carPark, ids.lakeTown].sort());
    expect(drivingGuide.routes).toHaveLength(1);

    expect(markerIds(restaurants)).toEqual([ids.cafeA, ids.cafeB, ids.cafeC]);
    expect(restaurants.routes).toEqual([]);
    expect(restaurants.missing).toEqual([]);
  });

  it("shows unused restaurants to everyone and other unused places to planners only", () => {
    const places = [
      ...trip.places,
      {
        ...trip.places[0], coordinates: { lat: -45, lng: 170 }, id: ids.documents, name: "Spare cafe",
      },
    ];
    const withSpare = { ...trip, places };

    expect(markerIds(getMapFeatures(withSpare))).toContain(ids.documents);
    expect(markerIds(getMapFeatures(withSpare))).not.toContain(ids.hillTown);
    expect(marker(getMapFeatures(withSpare), ids.documents).days).toEqual([]);
    expect(markerIds(getMapFeatures(withSpare, { guide: "restaurants", kind: "guide" }))).toContain(ids.documents);

    const all = getMapFeatures(withSpare, { kind: "trip" }, { includeUnusedPlaces: true });

    expect(markerIds(all).slice(-2).sort()).toEqual([ids.documents, ids.hillTown].sort());
  });

  it("leaves out drives, parking and rentals when the trip has no rental car", () => {
    const features = getMapFeatures({ ...trip, rentsCar: false });

    expect(markerIds(features)).toEqual([ids.cafeA, ids.cafeB, ids.cafeC, ids.lakeTown]);
    expect(features.routes).toEqual([]);
    expect(features.missing).toEqual([{
      itemId: ids.walk, name: "Glow-worm walk", sectionId: ids.ideas, type: "item",
    }]);
  });

  it("works on the shareable view and draws the same map", () => {
    const shared = getMapFeatures(projectShareable(trip));

    expect(markerIds(shared)).toEqual(markerIds(getMapFeatures(trip)));
    expect(JSON.stringify(shared)).not.toContain("SENTINEL");
  });
});

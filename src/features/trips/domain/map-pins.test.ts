import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { getMapFeatures } from "./map-features";
import { describePin, markerLinks } from "./map-pins";

const parsed = tripDocumentSchema.parse(richTripDocument);
const trip = {
  ...parsed,
  places: parsed.places.map((place, index) => ({ ...place, coordinates: { lat: -44 - index / 10, lng: 168 + index / 10 } })),
};

const markerOf = (placeId: string, source = trip, scope: Parameters<typeof getMapFeatures>[1] = { kind: "trip" }) => {
  const marker = getMapFeatures(source, scope, { includeUnusedPlaces: true }).markers.find((candidate) => candidate.id === placeId);

  if (!marker) {
    throw new Error(`No marker for ${placeId}`);
  }

  return marker;
};

describe("describePin", () => {
  it("draws a meal slot's options hollow, with the slot's number and the day's colour", () => {
    expect(describePin(markerOf(ids.cafeA))).toEqual({
      colors: [1], label: 1, mustSee: false, optional: false, variant: "option",
    });
  });

  it("draws a drive's stop as a numbered visit", () => {
    expect(describePin(markerOf(ids.lookout))).toMatchObject({ colors: [1], label: 2, variant: "visit" });
  });

  it("keeps a hotel neutral and unnumbered, whatever else uses its place", () => {
    expect(describePin(markerOf(ids.lakeTown))).toMatchObject({ colors: [], label: null, variant: "stay" });
  });

  it("draws parking as support in its day's colour and an unused place as unused", () => {
    expect(describePin(markerOf(ids.carPark))).toMatchObject({ colors: [1], label: null, variant: "support" });
    expect(describePin(markerOf(ids.hillTown))).toMatchObject({ colors: [], label: null, variant: "unused" });
  });

  it("marks must-sees and optional stops, and wears every day that uses the place", () => {
    const sections = trip.sections.map((section) => {
      if (section.id === ids.day1) {
        return { ...section, items: section.items.map((item) => (item.id === ids.lunchSlot ? { ...item, placeIds: [ids.cafeA], priority: "must" as const } : item)) };
      }

      return section.id === ids.day2
        ? { ...section, items: [{ ...trip.sections[1].items[1], id: ids.walk, placeIds: [ids.cafeA] }] }
        : section;
    });
    const drivingPlans = trip.drivingPlans.map((plan) => ({ ...plan, stops: plan.stops.map((stop) => ({ ...stop, optional: true })) }));
    const changed = { ...trip, drivingPlans, sections };

    expect(describePin(markerOf(ids.cafeA, changed))).toEqual({
      colors: [1, 2], label: 1, mustSee: true, optional: false, variant: "visit",
    });
    expect(describePin(markerOf(ids.lookout, changed))).toMatchObject({ optional: true, variant: "visit" });
    // Narrowed to the second day, it wears that day alone.
    expect(describePin(markerOf(ids.cafeA, changed, { kind: "day", sectionId: ids.day2 }))).toMatchObject({ colors: [2], label: 1 });
  });
});

describe("markerLinks", () => {
  it("links a restaurant to its day and the Restaurants guide", () => {
    expect(markerLinks(markerOf(ids.cafeA))).toEqual([{ sectionId: ids.day1, type: "day" }, { type: "restaurants" }]);
  });

  it("links a hotel's place to the hotel, the drive that ends there and the rental returned there, once each", () => {
    expect(markerLinks(markerOf(ids.lakeTown))).toEqual(expect.arrayContaining([
      { accommodationId: ids.lodge, type: "hotel" },
      { drivingPlanId: ids.coastDrive, type: "drive" },
      { carRentalId: ids.carRental, type: "rental" },
    ]));
    expect(markerLinks(markerOf(ids.lakeTown))).toHaveLength(3);
  });

  it("links parking to its day and has nothing for an unused place", () => {
    expect(markerLinks(markerOf(ids.carPark))).toEqual([{ sectionId: ids.day1, type: "day" }]);
    expect(markerLinks(markerOf(ids.hillTown))).toEqual([]);
  });
});

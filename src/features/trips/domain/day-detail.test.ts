import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { describeDayDetail } from "./day-detail";
import { projectShareable } from "./project-trip";

const trip = tripDocumentSchema.parse(richTripDocument);

describe("describeDayDetail", () => {
  it("resolves the day's stay, drive, places, notes and to-dos", () => {
    const day = describeDayDetail(trip, ids.day1);

    expect(day?.stay?.id).toBe(ids.lodge);
    expect(day?.drivingPlan?.id).toBe(ids.coastDrive);
    expect(day?.parkingPlace?.id).toBe(ids.carPark);
    expect(day?.weatherPlaces.map((place) => place.id)).toEqual([ids.lakeTown, ids.hillTown]);
    expect(day?.timeline.map((entry) => entry.item.id)).toEqual([ids.flight, ids.lunchSlot, ids.drive]);

    const lunch = day?.timeline.find((entry) => entry.item.id === ids.lunchSlot);

    expect(lunch?.places.map((place) => place.id)).toEqual([ids.cafeA, ids.cafeB, ids.cafeC]);
    expect(lunch?.notes.map((note) => note.id)).toEqual([ids.itemNote]);
    // Item notes are shown with their item, not again among the day's notes.
    expect(day?.notes.map((note) => note.id)).toEqual([ids.dayNote, ids.privateDayNote]);
    expect(day?.todos.map((todo) => todo.sectionId)).toEqual([ids.day1]);
  });

  it("lists weather places in order and skips ids that match no place", () => {
    const reordered = {
      ...trip,
      sections: trip.sections.map((section) => (section.id === ids.day1
        ? { ...section, weatherPlaceIds: [ids.hillTown, "10000000-0000-4000-8000-999999999999", ids.lakeTown] }
        : section)),
    };

    expect(describeDayDetail(reordered, ids.day1)?.weatherPlaces.map((place) => place.id))
      .toEqual([ids.hillTown, ids.lakeTown]);
    expect(describeDayDetail(trip, ids.day2)?.weatherPlaces).toEqual([]);
  });

  it("keeps private content out when given the shareable view", () => {
    const day = describeDayDetail(projectShareable(trip), ids.day1);

    expect(day?.notes.map((note) => note.id)).toEqual([ids.dayNote]);
    expect(JSON.stringify(day)).not.toContain("SENTINEL");
  });

  it("returns null for a day that is not in the trip", () => {
    expect(describeDayDetail(trip, "10000000-0000-4000-8000-999999999999")).toBeNull();
  });
});

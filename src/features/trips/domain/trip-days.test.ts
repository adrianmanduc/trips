import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { describeTripDays } from "./trip-days";

const trip = tripDocumentSchema.parse(richTripDocument);

describe("describeTripDays", () => {
  it("numbers and colours dated days in order and leaves undated sections neutral", () => {
    const days = describeTripDays(trip, { state: "undated" });

    expect(days.map((day) => [day.title, day.dayNumber, day.color])).toEqual([
      ["Ideas", null, null],
      ["Arrival and drive", 1, 1],
      ["Lake day", 2, 2],
      ["Hills", 3, 3],
    ]);
  });

  it("says where each night is spent, preferring the day's own overnight label", () => {
    const days = describeTripDays(trip, { state: "undated" });

    expect(days[1].overnight).toBe("Lake Town");
    expect(days[2].overnight).not.toBeNull();
  });

  it("marks the first stay and every change of stay", () => {
    const other = { ...trip.accommodations[0], id: "50000000-0000-4000-8000-000000000099", name: "Hill hut" };
    const moved = {
      ...trip,
      accommodations: [...trip.accommodations, other],
      sections: trip.sections.map((section) => (section.id === ids.day3 ? { ...section, accommodationId: other.id } : section)),
    };

    expect(describeTripDays(moved, { state: "undated" }).map((day) => day.newStay)).toEqual([false, true, false, true]);
  });

  it("marks today only when a day is planned for it", () => {
    const during = {
      dayNumber: 2, exactMatch: true, sectionId: ids.day2, state: "during", today: "2030-03-02",
    } as const;

    expect(describeTripDays(trip, during).filter((day) => day.isToday).map((day) => day.title)).toEqual(["Lake day"]);
    expect(describeTripDays(trip, { ...during, exactMatch: false }).some((day) => day.isToday)).toBe(false);
  });

  it("cycles colours after ten days", () => {
    const long = {
      ...trip,
      sections: Array.from({ length: 12 }, (_, index) => ({
        ...trip.sections[1],
        date: `2030-03-${String(index + 1).padStart(2, "0")}`,
        id: `60000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      })),
      travelWindow: { endDate: "2030-03-12", startDate: "2030-03-01" },
    };

    expect(describeTripDays(long, { state: "undated" }).map((day) => day.color)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2]);
  });
});

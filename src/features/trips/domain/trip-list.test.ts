import { describe, expect, it } from "vitest";

import { groupTrips, tripPhase } from "./trip-list";

import type { TripListPhaseInput, TripPhase } from "./trip-list";

const base: TripListPhaseInput = {
  endDate: null, startDate: null, status: "planned", timeZone: "UTC", windowMonth: null, windowYear: null,
};
const now = new Date("2030-03-10T12:00:00Z");

describe("tripPhase", () => {
  it.each<[string, Partial<TripListPhaseInput>, TripPhase]>([
    ["in progress", { endDate: "2030-03-12", startDate: "2030-03-08" }, "now"],
    ["on its last day", { endDate: "2030-03-10", startDate: "2030-03-08" }, "now"],
    ["not started", { endDate: "2030-04-12", startDate: "2030-04-08" }, "upcoming"],
    ["ended", { endDate: "2030-03-09", startDate: "2030-03-01" }, "past"],
    ["archived, whatever its dates", { endDate: "2030-04-12", startDate: "2030-04-08", status: "archived" }, "past"],
    ["a month this year", { windowMonth: 3, windowYear: 2030 }, "later"],
    ["a month in a past year", { windowMonth: 12, windowYear: 2029 }, "past"],
    ["an earlier month this year", { windowMonth: 2, windowYear: 2030 }, "past"],
    ["a month with no year", { windowMonth: 1 }, "later"],
    ["no dates", {}, "later"],
  ])("puts a trip %s in %s", (_label, trip, phase) => {
    expect(tripPhase({ ...base, ...trip }, now)).toBe(phase);
  });

  it("uses today in the trip's time zone, not the server's", () => {
    // 2030-03-10 12:00 UTC is already 2030-03-11 in Auckland.
    const trip = { ...base, endDate: "2030-03-12", startDate: "2030-03-11", timeZone: "Pacific/Auckland" };

    expect(tripPhase(trip, now)).toBe("now");
    expect(tripPhase({ ...trip, timeZone: "UTC" }, now)).toBe("upcoming");
  });
});

describe("groupTrips", () => {
  const trip = (title: string, phase: TripPhase, extra: Partial<TripListPhaseInput & { updatedAt: string }> = {}) => ({
    ...base, phase, title, updatedAt: "2030-01-01T00:00:00Z", ...extra,
  });

  it("orders each group the way the list shows it", () => {
    const groups = groupTrips([
      trip("Late upcoming", "upcoming", { startDate: "2030-06-01" }),
      trip("Soon", "upcoming", { startDate: "2030-04-01" }),
      trip("Undated, old edit", "later"),
      trip("Undated, new edit", "later", { updatedAt: "2030-02-01T00:00:00Z" }),
      trip("May", "later", { windowMonth: 5, windowYear: 2030 }),
      trip("Older past", "past", { endDate: "2029-01-05" }),
      trip("Recent past", "past", { endDate: "2030-02-05" }),
      trip("Past month", "past", { windowMonth: 10, windowYear: 2029 }),
      trip("Archived, undated", "past", { status: "archived" }),
    ]);

    expect(groups.now).toEqual([]);
    expect(groups.upcoming.map((item) => item.title)).toEqual(["Soon", "Late upcoming"]);
    expect(groups.later.map((item) => item.title)).toEqual(["May", "Undated, new edit", "Undated, old edit"]);
    // Dated and month-only trips interleave by when they ended; undated ones last.
    expect(groups.past.map((item) => item.title)).toEqual(["Recent past", "Past month", "Older past", "Archived, undated"]);
  });
});

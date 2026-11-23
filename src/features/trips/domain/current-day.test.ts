import { describe, expect, it } from "vitest";

import { resolveTripDay } from "./current-day";

const trip = {
  endDate: "2027-01-27",
  sections: [
    { date: null, id: "ideas" },
    { date: "2027-01-24", id: "day-1" },
    { date: "2027-01-25", id: "day-2" },
    // No planned day for 26 January.
    { date: "2027-01-27", id: "day-4" },
  ],
  startDate: "2027-01-24",
  timeZone: "Pacific/Auckland",
};

describe("resolveTripDay", () => {
  it("has no today for a trip without exact dates", () => {
    expect(resolveTripDay({ ...trip, endDate: null, startDate: null }, new Date())).toEqual({ state: "undated" });
  });

  it("counts down before the trip", () => {
    expect(resolveTripDay(trip, new Date("2027-01-20T12:00:00Z"))).toEqual({
      daysUntilStart: 3,
      state: "before",
      today: "2027-01-21",
    });
  });

  it("finds today's day in the trip's time zone while you are still at home", () => {
    // 21:30 UTC on 23 January is already the morning of 24 January in Auckland.
    expect(resolveTripDay(trip, new Date("2027-01-23T21:30:00Z"))).toEqual({
      dayNumber: 1,
      exactMatch: true,
      sectionId: "day-1",
      state: "during",
      today: "2027-01-24",
    });
  });

  it("uses the nearest earlier day on a date with no planned day", () => {
    expect(resolveTripDay(trip, new Date("2027-01-26T03:00:00Z"))).toMatchObject({
      dayNumber: 3,
      exactMatch: false,
      sectionId: "day-2",
      state: "during",
    });
  });

  it("finds the last day", () => {
    expect(resolveTripDay(trip, new Date("2027-01-27T09:00:00Z"))).toMatchObject({
      dayNumber: 4,
      sectionId: "day-4",
      state: "during",
    });
  });

  it("reports when the trip is over", () => {
    expect(resolveTripDay(trip, new Date("2027-01-28T12:00:00Z"))).toEqual({ state: "after", today: "2027-01-29" });
  });

  it("has no day yet when the first planned day starts later", () => {
    const lateStart = { ...trip, sections: [{ date: "2027-01-25", id: "day-2" }] };

    expect(resolveTripDay(lateStart, new Date("2027-01-24T03:00:00Z"))).toMatchObject({
      sectionId: null,
      state: "during",
    });
  });
});

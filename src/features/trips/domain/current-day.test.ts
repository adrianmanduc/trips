import { describe, expect, it } from "vitest";

import { resolveTripDay, tripClockZone } from "./current-day";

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

describe("a trip on several clocks", () => {
  // Fly from Bucharest on 19 January, Sydney from the 20th, New Zealand from the 22nd (the trip's own zone).
  const travels = {
    endDate: "2027-01-23",
    sections: [
      { date: "2027-01-19", id: "fly", timeZone: "Europe/Bucharest" },
      { date: "2027-01-20", id: "sydney-1", timeZone: "Australia/Sydney" },
      { date: "2027-01-21", id: "sydney-2", timeZone: "Australia/Sydney" },
      { date: "2027-01-22", id: "queenstown", timeZone: null },
      { date: "2027-01-23", id: "te-anau" },
    ],
    startDate: "2027-01-19",
    timeZone: "Pacific/Auckland",
  };
  const at = (instant: string) => resolveTripDay(travels, new Date(instant));

  it("is still before the trip the afternoon before you fly, on Bucharest's clock", () => {
    // 13:00 in Bucharest on the 18th is already the 19th in New Zealand.
    expect(at("2027-01-18T11:00:00Z")).toMatchObject({ daysUntilStart: 1, state: "before", today: "2027-01-18" });
    expect(tripClockZone(travels, new Date("2027-01-18T11:00:00Z"))).toBe("Europe/Bucharest");
  });

  it("stays on the travel day until it ends in Bucharest, though it is the next morning in Sydney", () => {
    // 16:00 in Bucharest on the 19th is 01:00 on the 20th in Sydney.
    expect(at("2027-01-19T14:00:00Z")).toMatchObject({ exactMatch: true, sectionId: "fly", state: "during", today: "2027-01-19" });
    // Bucharest's midnight: the first Sydney day.
    expect(at("2027-01-19T22:30:00Z")).toMatchObject({ dayNumber: 2, sectionId: "sydney-1", today: "2027-01-20" });
  });

  it("keeps a Sydney evening on its Sydney day, though New Zealand is past midnight", () => {
    // 22:30 in Sydney on the 20th is 00:30 on the 21st in New Zealand.
    expect(at("2027-01-20T11:30:00Z")).toMatchObject({ sectionId: "sydney-1", today: "2027-01-20" });
    expect(tripClockZone(travels, new Date("2027-01-20T11:30:00Z"))).toBe("Australia/Sydney");
  });

  it("uses the trip's zone for days without one of their own", () => {
    // 09:00 in New Zealand on the 23rd.
    expect(at("2027-01-22T20:00:00Z")).toMatchObject({ sectionId: "te-anau", today: "2027-01-23" });
    expect(tripClockZone(travels, new Date("2027-01-22T20:00:00Z"))).toBe("Pacific/Auckland");
  });

  it("moves on to the next day when a day ends before the next starts on its own clock (flying west)", () => {
    // Home from Auckland: the last day is on Bucharest's clock, eleven hours behind.
    const home = {
      ...travels,
      endDate: "2027-01-24",
      sections: [...travels.sections, { date: "2027-01-24", id: "home", timeZone: "Europe/Bucharest" }],
    };

    // 02:00 in Auckland on the 24th: Te Anau's day is over, though it is still the 23rd in Bucharest.
    expect(resolveTripDay(home, new Date("2027-01-23T13:00:00Z"))).toMatchObject({
      dayNumber: 6, exactMatch: true, sectionId: "home", state: "during", today: "2027-01-24",
    });
    expect(tripClockZone(home, new Date("2027-01-23T13:00:00Z"))).toBe("Europe/Bucharest");
  });

  it("ends the trip when its last day ends on that day's clock", () => {
    // New Zealand is UTC+13 in January: 23:30 on the last day, then 00:30 the day after.
    expect(at("2027-01-23T10:30:00Z")).toMatchObject({ state: "during", today: "2027-01-23" });
    expect(at("2027-01-23T11:30:00Z")).toMatchObject({ state: "after", today: "2027-01-24" });
  });
});

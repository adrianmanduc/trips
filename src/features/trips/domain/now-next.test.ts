import { describe, expect, it } from "vitest";

import { resolveLocalTime } from "./local-time";
import { nowAndNext } from "./now-next";

import type { DayTimelineRow } from "./day-detail";

const DATE = "2027-01-25";
const ZONE = "Pacific/Auckland";

type ItemFields = { timeLabel?: string, start?: { date?: string, time?: string, timeZone?: string }, end?: { date?: string, time?: string, timeZone?: string } };

const item = (id: string, fields: ItemFields): DayTimelineRow => ({
  item: {
    id, links: [], placeIds: [], state: "tentative", title: id, type: "activity", ...fields,
  },
  notes: [],
  places: [],
  row: "item",
} as unknown as DayTimelineRow);

const carPickUp = (time: string): DayTimelineRow => ({
  end: { date: DATE, time },
  kind: "pickUp",
  place: null,
  rental: { id: "rental" },
  row: "car",
} as unknown as DayTimelineRow);

/** The instant of a wall time on the trip's day, on `zone`'s clock. */
function at(time: string, zone = ZONE, date = DATE): Date {
  const resolved = resolveLocalTime(date, time, zone);

  if (resolved.kind !== "exact") {
    throw new Error(`${time} is not an exact time`);
  }

  return resolved.instant;
}

const rows = [
  item("breakfast", { timeLabel: "~08:30–09:00" }),
  item("morning", { timeLabel: "Morning" }),
  item("walk", { end: { time: "12:00" }, start: { time: "10:00" } }),
  carPickUp("12:15"),
  item("lunch", { timeLabel: "13:00" }),
  item("evening", { timeLabel: "Evening" }),
];

const marksAt = (time: string, timeline = rows) => nowAndNext(timeline, { date: DATE, now: at(time), timeZone: ZONE });

describe("nowAndNext", () => {
  it("has nothing on before the first entry", () => {
    expect(marksAt("07:00")).toEqual({ next: "breakfast", now: null });
  });

  it("ends an entry at the second time in its label", () => {
    expect(marksAt("08:45")).toEqual({ next: "walk", now: "breakfast" });
    expect(marksAt("09:30")).toEqual({ next: "walk", now: null });
  });

  it("ends an entry at its end time", () => {
    expect(marksAt("10:00")).toEqual({ next: "rental-pickUp", now: "walk" });
    expect(marksAt("11:59")).toEqual({ next: "rental-pickUp", now: "walk" });
  });

  it("ends an entry with no end when the next one starts, car events included", () => {
    expect(marksAt("12:20")).toEqual({ next: "lunch", now: "rental-pickUp" });
    expect(marksAt("13:05")).toEqual({ next: null, now: "lunch" });
  });

  it("keeps the last timed entry on after it starts, and skips entries with no time", () => {
    expect(marksAt("22:00")).toEqual({ next: null, now: "lunch" });
  });

  it("has nothing for a day with no times", () => {
    expect(marksAt("12:00", [item("a", { timeLabel: "Morning" }), item("b", {})])).toEqual({ next: null, now: null });
  });

  it("reads a flight on its own zone's clock and date", () => {
    // 07:00 in Sydney is 09:00 in Auckland in January.
    const timeline = [
      item("flight", { end: { date: DATE, time: "12:00", timeZone: ZONE }, start: { date: DATE, time: "07:00", timeZone: "Australia/Sydney" } }),
      item("dinner", { timeLabel: "18:00" }),
    ];

    // Sydney is still on 24 January at 00:30 in Auckland.
    expect(marksAt("00:30", timeline)).toEqual({ next: "flight", now: null });
    expect(marksAt("08:30", timeline)).toEqual({ next: "flight", now: null });
    expect(marksAt("09:00", timeline)).toEqual({ next: "dinner", now: "flight" });
    expect(marksAt("12:30", timeline)).toEqual({ next: "dinner", now: null });
  });

  it("counts an overnight flight from its arrival", () => {
    const timeline = [
      item("flight", { end: { date: DATE, time: "06:10", timeZone: ZONE }, start: { date: "2027-01-24", time: "21:05", timeZone: "Australia/Sydney" } }),
      item("breakfast", { timeLabel: "08:00" }),
    ];

    expect(marksAt("06:00", timeline)).toEqual({ next: "flight", now: null });
    expect(marksAt("07:00", timeline)).toEqual({ next: "breakfast", now: "flight" });
  });

  it("ends a label that runs past midnight on the next day", () => {
    expect(marksAt("23:30", [item("late", { timeLabel: "23:00–01:00" })])).toEqual({ next: null, now: "late" });
  });
});

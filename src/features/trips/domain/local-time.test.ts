import { describe, expect, it } from "vitest";

import { addDays, daysBetween, eachDate, isRealDate } from "@/utils/calendar-dates";

import {
  isValidTimeZone, localDateAt, minutesNowIn, resolveLocalTime
} from "./local-time";

describe("dates", () => {
  it("accepts real dates only", () => {
    expect(isRealDate("2027-01-31")).toBe(true);
    expect(isRealDate("2028-02-29")).toBe(true);
    expect(isRealDate("2027-02-29")).toBe(false);
    expect(isRealDate("2027-02-30")).toBe(false);
    expect(isRealDate("2027-13-01")).toBe(false);
    expect(isRealDate("27-01-01")).toBe(false);
  });

  it("does date arithmetic across months and years", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2027-01-24", "2027-02-12")).toBe(19);
    expect(eachDate("2027-01-30", "2027-02-02")).toEqual(["2027-01-30", "2027-01-31", "2027-02-01", "2027-02-02"]);
  });
});

describe("local time", () => {
  it("recognises IANA zones", () => {
    expect(isValidTimeZone("Pacific/Auckland")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });

  it("gives the calendar date in the trip's zone, not the device's", () => {
    // 23:30 in Bucharest is already 10:30 the next morning in Auckland.
    const instant = new Date("2027-01-24T21:30:00Z");

    expect(localDateAt(instant, "Europe/Bucharest")).toBe("2027-01-24");
    expect(localDateAt(instant, "Pacific/Auckland")).toBe("2027-01-25");
  });

  it("resolves an ordinary local time to one instant", () => {
    expect(resolveLocalTime("2027-01-24", "13:05", "Pacific/Auckland")).toEqual({
      instant: new Date("2027-01-24T00:05:00Z"),
      kind: "exact",
    });
  });

  it("reports a time skipped when clocks go forward", () => {
    // Europe moves from 03:00 to 04:00 local time on 28 March 2027 (EET).
    expect(resolveLocalTime("2027-03-28", "03:30", "Europe/Bucharest")).toEqual({ kind: "nonexistent" });
  });

  it("reports a time that happens twice when clocks go back", () => {
    // New Zealand moves from 03:00 back to 02:00 on 4 April 2027.
    const result = resolveLocalTime("2027-04-04", "02:30", "Pacific/Auckland");

    expect(result.kind).toBe("ambiguous");
  });

  it("reads minutes past midnight on the zone's clock, across clock changes", () => {
    // 20:30 UTC on 24 January is 09:30 the next morning in Auckland (NZDT, +13).
    expect(minutesNowIn(new Date("2027-01-24T20:30:00Z"), "Pacific/Auckland")).toBe(570);
    expect(minutesNowIn(new Date("2027-01-24T20:30:00Z"), "Australia/Sydney")).toBe(450);
    // After clocks go back on 4 April 2027 Auckland is +12: 22:00 UTC is 10:00.
    expect(minutesNowIn(new Date("2027-04-04T22:00:00Z"), "Pacific/Auckland")).toBe(600);
  });
});

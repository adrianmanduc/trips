import { describe, expect, it } from "vitest";

import { describeTimeZone, listTimeZones } from "./time-zones";

describe("time zones", () => {
  // Winter in Europe, summer in New Zealand.
  const january = new Date("2030-01-15T12:00:00Z");

  it("describes a zone by city, region and current GMT offset", () => {
    expect(describeTimeZone("Europe/Bucharest", january)).toMatchObject({
      city: "Bucharest", offset: "GMT+2", offsetMinutes: 120, region: "Europe",
    });
    expect(describeTimeZone("America/Argentina/Buenos_Aires", january)).toMatchObject({
      city: "Buenos Aires", offset: "GMT-3", region: "America / Argentina",
    });
    expect(describeTimeZone("Asia/Kolkata", january)).toMatchObject({ offset: "GMT+5:30", offsetMinutes: 330 });
    expect(describeTimeZone("UTC", january)).toMatchObject({ city: "UTC", offset: "GMT", offsetMinutes: 0, region: "" });
  });

  it("follows daylight saving", () => {
    expect(describeTimeZone("Pacific/Auckland", january).offset).toBe("GMT+13");
    expect(describeTimeZone("Pacific/Auckland", new Date("2030-07-15T12:00:00Z")).offset).toBe("GMT+12");
  });

  it("lists zones west to east and always includes the chosen one", () => {
    const zones = listTimeZones("UTC", january);
    const minutes = zones.map((zone) => zone.offsetMinutes);

    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    expect(zones.some((zone) => zone.id === "UTC")).toBe(true);
  });

  it("is searchable by city, region and offset", () => {
    const bucharest = describeTimeZone("Europe/Bucharest", january);

    for (const query of ["bucharest", "europe", "gmt+2"]) {
      expect(bucharest.search).toContain(query);
    }
  });
});

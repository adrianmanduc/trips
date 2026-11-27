import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
// Real v1 to v5 files, frozen when the next version shipped. Never edit them: old files on people's devices look like this.
import richTripV1 from "../fixtures/rich-trip.v1.json";
import richTripV2 from "../fixtures/rich-trip.v2.json";
import richTripV3 from "../fixtures/rich-trip.v3.json";
import richTripV4 from "../fixtures/rich-trip.v4.json";
import richTripV5 from "../fixtures/rich-trip.v5.json";

import { parseTripDocumentValue } from "./parse-trip-document";
import { upgradeTripDocument } from "./trip-document-versions";

import type { TripDocumentUpgrade } from "./trip-document-versions";

describe("Trip JSON versions", () => {
  it("reads current documents unchanged", () => {
    const result = parseTripDocumentValue(richTripDocument);

    expect(result).toMatchObject({ ok: true, upgradedFrom: null });
  });

  it.each([
    [{}, "missing_version"],
    [{ schemaVersion: "1" }, "unsupported_version"],
    [{ schemaVersion: 0 }, "unsupported_version"],
    [{ schemaVersion: 1.5 }, "unsupported_version"],
    [{ schemaVersion: 7 }, "newer_version"],
  ])("refuses %o as %s", (document, code) => {
    expect(upgradeTripDocument(document)).toEqual({ code, ok: false });
  });

  // A pretend history: v1 → v2 renamed `title`, v2 → v3 added a default.
  const upgrades: TripDocumentUpgrade[] = [
    { from: 1, upgrade: ({ title, ...rest }) => ({ ...rest, name: title }) },
    { from: 2, upgrade: (document) => ({ ...document, theme: "default" }) },
  ];

  it("upgrades an old document one step at a time, in order", () => {
    expect(upgradeTripDocument({ schemaVersion: 1, title: "Coast" }, { current: 3, upgrades })).toEqual({
      document: { name: "Coast", schemaVersion: 3, theme: "default" }, ok: true, upgradedFrom: 1,
    });
    expect(upgradeTripDocument({ name: "Coast", schemaVersion: 2 }, { current: 3, upgrades })).toMatchObject({
      document: { schemaVersion: 3, theme: "default" }, upgradedFrom: 2,
    });
  });

  it("refuses an old version when a step is missing from the chain", () => {
    expect(upgradeTripDocument({ schemaVersion: 1 }, { current: 3, upgrades: upgrades.slice(1) }))
      .toEqual({ code: "unsupported_version", ok: false });
  });

  it("imports a v1 file: it gains an empty country list", () => {
    const result = parseTripDocumentValue(richTripV1);

    expect(result).toMatchObject({ ok: true, upgradedFrom: 1 });
    expect(result.ok && result.document).toMatchObject({ countries: [], schemaVersion: 6 });
  });

  it("imports a v2 file: a day's weather place becomes a one-place list", () => {
    const result = parseTripDocumentValue(richTripV2);

    expect(result).toMatchObject({ ok: true, upgradedFrom: 2 });
    expect(result.ok && result.document.schemaVersion).toBe(6);
    expect(result.ok && result.document.countries).toEqual(["NZ", "AU"]);
    expect(result.ok && result.document.sections.map((section) => section.weatherPlaceIds))
      .toEqual([[], [ids.lakeTown], [], []]);
  });

  it("upgrades v1 weather places through every step", () => {
    const result = parseTripDocumentValue(richTripV1);

    expect(result.ok && result.document.sections.find((section) => section.id === ids.day1)?.weatherPlaceIds)
      .toEqual([ids.lakeTown]);
  });

  it("ignores a weatherPlaceIds field in a v2 file", () => {
    // v2 never had `weatherPlaceIds`; the upgrade derives it from `weatherPlaceId` alone.
    const result = parseTripDocumentValue({
      ...richTripV2,
      sections: richTripV2.sections.map((section) => ({ ...section, weatherPlaceIds: [ids.cafeA] })),
    });

    expect(result.ok && result.document.sections.map((section) => section.weatherPlaceIds))
      .toEqual([[], [ids.lakeTown], [], []]);
  });

  it("imports a v3 file: a trip with driving plans rents a car and has no rentals yet", () => {
    const result = parseTripDocumentValue(richTripV3);

    expect(result).toMatchObject({ ok: true, upgradedFrom: 3 });
    expect(result.ok && result.document).toMatchObject({ carRentals: [], rentsCar: true, schemaVersion: 6 });
  });

  it("imports a v4 file as it is: the budget fields it lacks are all optional", () => {
    const result = parseTripDocumentValue(richTripV4);

    expect(result).toMatchObject({ ok: true, upgradedFrom: 4 });
    expect(result.ok && result.document.schemaVersion).toBe(6);
    expect(result.ok && result.document.sensitive).toEqual(richTripV4.sensitive);
  });

  it("imports a v5 file as it is: its days have no time zone of their own, so they keep the trip's", () => {
    const result = parseTripDocumentValue(richTripV5);

    expect(result).toMatchObject({ ok: true, upgradedFrom: 5 });
    expect(result.ok && result.document.schemaVersion).toBe(6);
    expect(result.ok && result.document.sections.every((section) => section.timeZone === undefined)).toBe(true);
  });

  it("upgrades a v3 trip without driving plans to one that rents no car", () => {
    const result = parseTripDocumentValue({ id: ids.trip, schemaVersion: 3, slug: "plain", title: "Plain" });

    expect(result.ok && result.document).toMatchObject({ carRentals: [], rentsCar: false });
  });

  it("ignores rentsCar and carRentals fields in a v3 file", () => {
    // v3 never had them; the upgrade sets both, so stray values are replaced, not trusted.
    const result = parseTripDocumentValue({
      carRentals: richTripDocument.carRentals,
      id: ids.trip,
      rentsCar: true,
      schemaVersion: 3,
      slug: "plain",
      title: "Plain",
    });

    expect(result.ok && result.document).toMatchObject({ carRentals: [], rentsCar: false });
  });

  it("ignores a countries field in a v1 file", () => {
    // v1 never had `countries`; the upgrade sets it, so a stray value is replaced, not trusted.
    const result = parseTripDocumentValue({ ...richTripV3, schemaVersion: 1 });

    expect(result.ok && result.document.countries).toEqual([]);
  });

  it("keeps every id through parsing", () => {
    const result = parseTripDocumentValue(richTripDocument);

    expect(result.ok && result.document.accommodations[0].id).toBe(ids.lodge);
  });
});

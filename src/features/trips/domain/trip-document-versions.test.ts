import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
// A real v1 file, frozen when v2 shipped. Never edit it: old files on people's devices look like this.
import richTripV1 from "../fixtures/rich-trip.v1.json";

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
    [{ schemaVersion: 3 }, "newer_version"],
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
    expect(result.ok && result.document).toMatchObject({ countries: [], schemaVersion: 2 });
  });

  it("ignores a countries field in a v1 file", () => {
    // v1 never had `countries`; the upgrade sets it, so a stray value is replaced, not trusted.
    const result = parseTripDocumentValue({ ...richTripDocument, schemaVersion: 1 });

    expect(result.ok && result.document.countries).toEqual([]);
  });

  it("keeps every id through parsing", () => {
    const result = parseTripDocumentValue(richTripDocument);

    expect(result.ok && result.document.accommodations[0].id).toBe(ids.lodge);
  });
});

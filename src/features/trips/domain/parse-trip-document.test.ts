import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { TRIP_DOCUMENT_LIMITS } from "../schema/limits";
import { tripDocumentSchema } from "../schema/trip-document";

import { parseTripDocument, parseTripDocumentValue } from "./parse-trip-document";
import { summarizeTripDocument } from "./summary";

import type { TripDocument } from "../schema/trip-document";

/** A deep copy of the parsed rich trip, changed by `edit`. */
function variant(edit: (document: TripDocument) => void) {
  const document = tripDocumentSchema.parse(structuredClone(richTripDocument));
  edit(document);
  return document;
}

function issuesOf(value: unknown) {
  const result = parseTripDocumentValue(value);

  return result.ok ? [] : result.issues;
}

describe("parseTripDocument", () => {
  it("accepts the rich synthetic trip and fills defaults", () => {
    const result = parseTripDocument(JSON.stringify(richTripDocument));

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.document.sections[0].details).toEqual({});
      expect(result.document.todos[1].visibility).toBe("private");
      expect(summarizeTripDocument(result.document)).toMatchObject({
        accommodations: 1, carRentals: 1, days: 3, items: 4, notes: 4, places: 7, privateDetails: 5, todos: 3, undatedSections: 1,
      });
    }
  });

  it("refuses oversized input before parsing it", () => {
    const text = `{"schemaVersion":1,"padding":"${"x".repeat(TRIP_DOCUMENT_LIMITS.maxBytes)}"}`;

    expect(parseTripDocument(text)).toEqual({ issues: [{ code: "too_large", path: "" }], ok: false });
  });

  it("reports malformed JSON", () => {
    expect(parseTripDocument("{ not json")).toEqual({ issues: [{ code: "invalid_json", path: "" }], ok: false });
  });

  it("recognises a viewer download and asks for canonical Trip JSON", () => {
    expect(issuesOf({ format: "trip-share", schemaVersion: 1 })).toEqual([{ code: "viewer_snapshot", path: "format" }]);
  });

  it("reports missing and unsupported versions explicitly", () => {
    expect(issuesOf({ title: "x" })).toEqual([{ code: "missing_version", path: "schemaVersion" }]);
    expect(issuesOf({ schemaVersion: 99 })).toEqual([{ code: "newer_version", path: "schemaVersion" }]);
    expect(issuesOf({ schemaVersion: "one" })).toEqual([{ code: "unsupported_version", path: "schemaVersion" }]);
  });

  it("reports missing fields, unknown fields and bad formats with paths", () => {
    const issues = issuesOf(variant((document) => {
      delete (document as Record<string, unknown>).title;
      (document.sections[1] as Record<string, unknown>).colour = "red";
      document.sections[1].date = "1 March";
    }));

    expect(issues).toEqual(expect.arrayContaining([
      { code: "required", path: "title" },
      { code: "unknown_field", path: "sections[1].colour" },
      { code: "invalid_format", path: "sections[1].date" },
    ]));
  });

  it.each([
    ["a duplicated id", (d: TripDocument) => { d.places[1].id = ids.cafeA; }, "duplicate_id", "places[1].id"],
    ["a dangling reference", (d: TripDocument) => { d.sections[1].accommodationId = ids.cafeA; }, "unknown_reference", "sections[1].accommodationId"],
    ["a reference to another kind of record", (d: TripDocument) => { d.todos[1].sectionId = ids.lodge; }, "unknown_reference", "todos[1].sectionId"],
    ["a weather place that is not a place", (d: TripDocument) => { d.sections[1].weatherPlaceIds[1] = ids.lodge; }, "unknown_reference", "sections[1].weatherPlaceIds[1]"],
    ["a weather place listed twice in a day", (d: TripDocument) => {
      d.sections[1].weatherPlaceIds.push(ids.lakeTown);
    }, "duplicate_reference", "sections[1].weatherPlaceIds[2]"],
    ["more than ten weather places in a day", (d: TripDocument) => {
      d.sections[1].weatherPlaceIds = Array.from({ length: 11 }, () => ids.lakeTown);
    }, "too_many", "sections[1].weatherPlaceIds"],
    ["an impossible date", (d: TripDocument) => { d.todos[0].dueDate = "2030-02-30"; }, "invalid_date", "todos[0].dueDate"],
    ["a day outside the trip dates", (d: TripDocument) => { d.sections[3].date = "2030-03-09"; }, "date_outside_window", "sections[3].date"],
    ["two days on one date", (d: TripDocument) => { d.sections[3].date = "2030-03-02"; }, "duplicate_date", "sections[3].date"],
    ["days out of date order", (d: TripDocument) => {
      d.sections[2].date = "2030-03-03";
      d.sections[3].date = "2030-03-02";
    }, "dates_out_of_order", "sections[3].date"],
    ["a dated day without trip dates", (d: TripDocument) => { d.travelWindow = { month: 3 }; }, "dated_day_without_dates", "sections[1].date"],
    ["an unknown time zone", (d: TripDocument) => { d.timeZone = "Mars/Olympus"; }, "invalid_time_zone", "timeZone"],
    ["a local time skipped by DST", (d: TripDocument) => {
      d.sections[1].items[1].start = { date: "2030-03-31", time: "03:30", timeZone: "Europe/Bucharest" };
    }, "nonexistent_local_time", "sections[1].items[1].start.time"],
    ["an arrival before departure", (d: TripDocument) => {
      d.sections[1].items[0].end = { date: "2030-02-28", time: "20:00", timeZone: "Australia/Sydney" };
    }, "end_before_start", "sections[1].items[0].end"],
    ["a check-out before check-in", (d: TripDocument) => { d.accommodations[0].checkOut = "2030-03-01"; }, "end_before_start", "accommodations[0].checkOut"],
    ["a rental pick-up place that is not a place", (d: TripDocument) => {
      d.carRentals[0].pickUp.placeId = ids.lodge;
    }, "unknown_reference", "carRentals[0].pickUp.placeId"],
    ["a rental drop-off at a missing place", (d: TripDocument) => {
      d.carRentals[0].dropOff.placeId = "10000000-0000-4000-8000-0000000000fe";
    }, "unknown_reference", "carRentals[0].dropOff.placeId"],
    ["an impossible rental date", (d: TripDocument) => { d.carRentals[0].dropOff.date = "2030-02-30"; }, "invalid_date", "carRentals[0].dropOff.date"],
    ["a rental dropped off before pick-up", (d: TripDocument) => { d.carRentals[0].dropOff.date = "2030-02-28"; }, "end_before_start", "carRentals[0].dropOff.date"],
    ["a same-day rental dropped off before its pick-up time", (d: TripDocument) => {
      d.carRentals[0].dropOff = { date: "2030-03-01", time: "13:50" };
    }, "end_before_start", "carRentals[0].dropOff.time"],
    ["a private detail on a missing car rental", (d: TripDocument) => {
      d.sensitive[4] = { ...d.sensitive[4], target: { id: ids.lodge, type: "carRental" } };
    }, "unknown_reference", "sensitive[4].target.id"],
    ["an unknown currency", (d: TripDocument) => {
      d.sensitive[0] = { ...d.sensitive[0], fields: { amount: 1, currency: "ZZZ" } } as never;
    }, "invalid_currency", "sensitive[0].fields.currency"],
    ["a done task without completion time", (d: TripDocument) => { d.todos[0].status = "done"; }, "done_without_completion", "todos[0].completedAt"],
    ["a note on another day's item", (d: TripDocument) => {
      d.sections[2].notes = [{
        id: "10000000-0000-4000-8000-0000000000ff", itemId: ids.lunchSlot, kind: "note", text: "x", visibility: "private"
      }];
    }, "note_item_other_day", "sections[2].notes[0].itemId"],
  ])("reports %s", (_label, edit, code, path) => {
    expect(issuesOf(variant(edit))).toContainEqual({ code, path });
  });

  it("accepts a flight that lands 'earlier' by the clock in another zone", () => {
    // Departs 21:05 Sydney, lands 13:20 the next day in Auckland: 3h15 later.
    expect(issuesOf(richTripDocument)).toEqual([]);
  });

  it("accepts a same-day rental dropped off after its pick-up time", () => {
    expect(issuesOf(variant((document) => {
      document.carRentals[0].dropOff = { date: "2030-03-01", time: "18:00" };
    }))).toEqual([]);
  });

  it("never echoes submitted values in issues", () => {
    const issues = issuesOf(variant((document) => {
      document.sections[1].date = "SENTINEL-DATE";
      document.sensitive[0] = { ...document.sensitive[0], fields: { amount: "SENTINEL-AMOUNT" } } as never;
      document.places[0].id = "SENTINEL-ID";
      document.carRentals[0].pickUp.date = "SENTINEL-CAR-DATE";
    }));

    expect(issues.length).toBeGreaterThan(0);
    expect(JSON.stringify(issues)).not.toContain("SENTINEL");
  });
});

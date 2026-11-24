import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../../fixtures/rich-trip";
import { tripDocumentSchema } from "../../schema/trip-document";

import { documentToSnapshot, snapshotToDocument } from "./document-snapshot";

const document = tripDocumentSchema.parse(richTripDocument);

describe("document ⇄ snapshot", () => {
  it("round-trips a document without losing content", () => {
    expect(snapshotToDocument(documentToSnapshot(document))).toEqual(document);
  });

  it("produces database rows with order, references and explicit nulls", () => {
    const snapshot = documentToSnapshot(document);

    expect(snapshot.sections.map((section) => section.sort_order)).toEqual([0, 1, 2, 3]);
    expect(snapshot.item_places.filter((link) => link.item_id === ids.lunchSlot).map((link) => link.place_id))
      .toEqual([ids.cafeA, ids.cafeB, ids.cafeC]);
    expect(snapshot.section_weather_places).toEqual([
      { place_id: ids.lakeTown, section_id: ids.day1, sort_order: 0 },
      { place_id: ids.hillTown, section_id: ids.day1, sort_order: 1 },
    ]);
    expect(snapshot.notes.find((note) => note.id === ids.planningNote)?.section_id).toBeNull();
    expect(snapshot.private_details.find((detail) => detail.id === ids.lodgePrice)).toMatchObject({
      accommodation_id: ids.lodge, item_id: null, section_id: null,
    });
    expect(snapshot.todos.every((todo) => todo.completed_by === null)).toBe(true);
    expect(snapshot.trip).toMatchObject({ end_date: "2030-03-03", start_date: "2030-03-01", window_month: null });
  });

  it("reads rows as the database returns them", () => {
    const snapshot = documentToSnapshot(document);
    // Postgres returns time columns with seconds and keeps bookkeeping columns.
    const fromDatabase = {
      ...snapshot,
      items: snapshot.items.map((item) => ({
        ...item,
        created_at: "2030-01-01T00:00:00+00:00",
        end_time: item.end_time && `${item.end_time}:00`,
        start_time: item.start_time && `${item.start_time}:00`,
        version: 3,
      })),
      todos: snapshot.todos.map((todo) => ({ ...todo, completed_by: "11111111-1111-4111-8111-111111111111" })),
    };

    const result = snapshotToDocument(fromDatabase);

    expect(result.sections[1].items[0].start).toEqual({ date: "2030-02-28", time: "21:05", timeZone: "Australia/Sydney" });
    expect(JSON.stringify(result)).not.toContain("11111111-1111-4111-8111-111111111111");
  });

  it("orders a day's weather places by sort order, whatever order the rows arrive in", () => {
    const snapshot = documentToSnapshot(document);
    const result = snapshotToDocument({ ...snapshot, section_weather_places: [...snapshot.section_weather_places].reverse() });

    expect(result.sections.find((section) => section.id === ids.day1)?.weatherPlaceIds).toEqual([ids.lakeTown, ids.hillTown]);
    expect(result.sections.find((section) => section.id === ids.day2)?.weatherPlaceIds).toEqual([]);
  });

  it("keeps a month-only window", () => {
    const monthOnly = tripDocumentSchema.parse({ ...richTripDocument, sections: [], travelWindow: { month: 1 } });

    expect(snapshotToDocument(documentToSnapshot(monthOnly)).travelWindow).toEqual({ month: 1 });
  });
});

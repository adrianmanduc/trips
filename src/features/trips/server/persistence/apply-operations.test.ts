import { describe, expect, it, vi } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../../fixtures/rich-trip";
import { tripDocumentSchema } from "../../schema/trip-document";
import { TripError } from "../errors";

import { applyOperations } from "./apply-operations";
import { documentToSnapshot } from "./document-snapshot";

vi.mock("server-only", () => ({}));

const snapshot = documentToSnapshot(tripDocumentSchema.parse(richTripDocument));
const table = "trip_section_weather_places";

const weatherOf = (result: typeof snapshot, sectionId: string) => result.section_weather_places
  .filter((link) => link.section_id === sectionId)
  .sort((a, b) => a.sort_order - b.sort_order)
  .map((link) => link.place_id);

describe("applyOperations: day weather places", () => {
  it("links a place to a day and re-orders an existing link", () => {
    const result = applyOperations(snapshot, [
      { op: "insert", row: { place_id: ids.lakeTown, section_id: ids.day2, sort_order: 0 }, table },
      { op: "insert", row: { place_id: ids.lakeTown, section_id: ids.day1, sort_order: 5 }, table },
    ]);

    expect(weatherOf(result, ids.day2)).toEqual([ids.lakeTown]);
    expect(weatherOf(result, ids.day1)).toEqual([ids.hillTown, ids.lakeTown]);
    // The caller's snapshot is untouched.
    expect(weatherOf(snapshot, ids.day1)).toEqual([ids.lakeTown, ids.hillTown]);
  });

  it("unlinks a place, and refuses to unlink one that is not linked", () => {
    const result = applyOperations(snapshot, [{ op: "delete", row: { place_id: ids.lakeTown, section_id: ids.day1 }, table }]);

    expect(weatherOf(result, ids.day1)).toEqual([ids.hillTown]);
    expect(() => applyOperations(snapshot, [{ op: "delete", row: { place_id: ids.lakeTown, section_id: ids.day2 }, table }]))
      .toThrow(TripError);
  });

  it("refuses a link to a record that is not a day or not a place of this trip", () => {
    expect(() => applyOperations(snapshot, [{ op: "insert", row: { place_id: ids.lodge, section_id: ids.day1 }, table }]))
      .toThrow(TripError);
    expect(() => applyOperations(snapshot, [{ op: "insert", row: { place_id: ids.lakeTown, section_id: ids.lunchSlot }, table }]))
      .toThrow(TripError);
  });

  it("drops the links when their place or their day is deleted", () => {
    const withoutPlace = applyOperations(snapshot, [{ id: ids.lakeTown, op: "delete", table: "trip_places" }]);
    const withoutDay = applyOperations(snapshot, [{ id: ids.day1, op: "delete", table: "trip_sections" }]);

    expect(weatherOf(withoutPlace, ids.day1)).toEqual([ids.hillTown]);
    expect(withoutDay.section_weather_places).toEqual([]);
  });
});

describe("applyOperations: car rentals", () => {
  it("clears a rental's place when the place is deleted", () => {
    const result = applyOperations(snapshot, [{ id: ids.lakeTown, op: "delete", table: "trip_places" }]);

    expect(result.car_rentals[0]).toMatchObject({ drop_off_place_id: null, id: ids.carRental });
  });

  it("deletes a rental's private details with it", () => {
    const result = applyOperations(snapshot, [{ id: ids.carRental, op: "delete", table: "trip_car_rentals" }]);

    expect(result.car_rentals).toEqual([]);
    expect(result.private_details.map((detail) => detail.id)).not.toContain(ids.carReference);
  });

  it("inserts a rental with the table's defaults", () => {
    const rentalId = "10000000-0000-4000-8000-0000000000c0";
    const result = applyOperations(snapshot, [{
      op: "insert",
      row: { company: "Hill Cars", drop_off_date: "2030-03-03", id: rentalId, pick_up_date: "2030-03-02" },
      table: "trip_car_rentals",
    }]);

    expect(result.car_rentals.find((rental) => rental.id === rentalId)).toMatchObject({
      links: [], reservation_url: null, sort_order: 0, status: null,
    });
  });
});
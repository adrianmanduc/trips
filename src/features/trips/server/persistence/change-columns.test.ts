import { describe, expect, it, vi } from "vitest";

import { tripChangeSchema, tripChangeSetSchema } from "../../schema/trip-changes";

import { changeSetColumns, toDatabaseOperations } from "./change-columns";

vi.mock("server-only", () => ({}));

const id = "10000000-0000-4000-8000-000000000001";
const sectionId = "10000000-0000-4000-8000-000000000002";

describe("toDatabaseOperations", () => {
  it("inserts a created record with its columns and id", () => {
    const change = tripChangeSchema.parse({
      entity: "item",
      fields: {
        sectionId, sortOrder: 2, startTime: "13:05", startTimeZone: "Pacific/Auckland", title: "Lunch", type: "meal"
      },
      id,
      op: "create",
    });

    expect(toDatabaseOperations([change])).toEqual([{
      op: "insert",
      row: {
        id,
        section_id: sectionId,
        sort_order: 2,
        start_time: "13:05",
        start_time_zone: "Pacific/Auckland",
        title: "Lunch",
        type: "meal",
      },
      table: "itinerary_items",
    }]);
  });

  it("updates only the changed columns, with the expected version", () => {
    const change = tripChangeSchema.parse({
      entity: "accommodation", expectedVersion: 3, fields: { checkOut: null }, id, op: "update"
    });

    expect(toDatabaseOperations([change])).toEqual([
      {
        expectedVersion: 3, id, op: "update", row: { check_out_date: null }, table: "trip_accommodations"
      },
    ]);
  });

  it("links and unlinks item places by insert and delete", () => {
    const { changes } = tripChangeSetSchema.parse({
      changes: [
        {
          entity: "itemPlace", itemId: id, op: "link", placeId: sectionId, sortOrder: 1
        },
        { entity: "itemPlace", itemId: id, op: "unlink", placeId: sectionId },
      ],
      expectedRevision: 4,
    });

    expect(toDatabaseOperations(changes)).toEqual([
      { op: "insert", row: { item_id: id, place_id: sectionId, sort_order: 1 }, table: "itinerary_item_places" },
      { op: "delete", row: { item_id: id, place_id: sectionId }, table: "itinerary_item_places" },
    ]);
  });

  it("links, re-orders and unlinks a day's weather places by insert and delete", () => {
    const { changes } = tripChangeSetSchema.parse({
      changes: [
        { entity: "sectionWeatherPlace", op: "link", placeId: id, sectionId },
        {
          entity: "sectionWeatherPlace", op: "link", placeId: id, sectionId, sortOrder: 2
        },
        { entity: "sectionWeatherPlace", op: "unlink", placeId: id, sectionId },
      ],
      expectedRevision: 4,
    });

    expect(toDatabaseOperations(changes)).toEqual([
      { op: "insert", row: { place_id: id, section_id: sectionId, sort_order: 0 }, table: "trip_section_weather_places" },
      { op: "insert", row: { place_id: id, section_id: sectionId, sort_order: 2 }, table: "trip_section_weather_places" },
      { op: "delete", row: { place_id: id, section_id: sectionId }, table: "trip_section_weather_places" },
    ]);
  });

  it("sends every private-detail target so moving a detail clears the old one", () => {
    const change = tripChangeSchema.parse({
      entity: "privateDetail",
      fields: { category: "price", fields: { amount: 120, currency: "EUR" }, placeId: id, sortOrder: 0 },
      id,
      op: "update",
    });

    expect(toDatabaseOperations([change])[0]).toMatchObject({
      op: "update",
      row: {
        accommodation_id: null,
        booking_item_id: null,
        car_rental_id: null,
        driving_plan_id: null,
        item_id: null,
        place_id: id,
        section_id: null,
      },
    });
  });

  it("creates a car rental with its pick-up and drop-off columns", () => {
    const change = tripChangeSchema.parse({
      entity: "carRental",
      fields: {
        company: "Lakes Car Hire", dropOffDate: "2030-03-03", pickUpDate: "2030-03-01", pickUpPlaceId: sectionId, pickUpTime: "13:50", sortOrder: 0,
      },
      id,
      op: "create",
    });

    expect(toDatabaseOperations([change])).toEqual([{
      op: "insert",
      row: {
        company: "Lakes Car Hire",
        drop_off_date: "2030-03-03",
        id,
        pick_up_date: "2030-03-01",
        pick_up_place_id: sectionId,
        pick_up_time: "13:50",
        sort_order: 0,
      },
      table: "trip_car_rentals",
    }]);
  });

  it("refuses a car rental field outside the allowlist", () => {
    expect(tripChangeSchema.safeParse({
      entity: "carRental", fields: { tripId: id }, id, op: "update",
    }).success).toBe(false);
    expect(tripChangeSchema.safeParse({
      entity: "carRental", fields: { company: "Lakes Car Hire", sortOrder: 0 }, id, op: "create",
    }).success).toBe(false);
  });

  it("updates the trip row itself", () => {
    const change = tripChangeSchema.parse({ entity: "trip", fields: { timeZone: "Europe/Bucharest" }, op: "update" });

    expect(toDatabaseOperations([change])).toEqual([{ op: "update", row: { time_zone: "Europe/Bucharest" }, table: "trips" }]);
  });
});

describe("changeSetColumns", () => {
  it("lists every writable column per table", () => {
    const columns = changeSetColumns();

    expect(columns.trip_todos).not.toContain("status");
    expect(columns.trip_todos).not.toContain("completed_by");
    // Written by the date-range flow only; editor change sets cannot set it.
    expect(columns.trips).toContain("start_date");
    expect(columns.trip_sections).not.toContain("weather_place_id");
    expect(columns.trip_section_weather_places).toEqual(["section_id", "place_id", "sort_order"]);
    expect(columns.trips).toContain("rents_car");
    expect(columns.itinerary_items).toContain("google_place_id");
    expect(columns.trip_private_details).toContain("car_rental_id");
    expect(columns.trip_car_rentals).not.toContain("trip_id");
    expect(Object.keys(columns)).toHaveLength(16);
  });
});

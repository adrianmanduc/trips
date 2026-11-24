import { describe, expect, it } from "vitest";

import { tripChangeSchema, tripChangeSetSchema } from "./trip-changes";

const id = "10000000-0000-4000-8000-000000000001";
const sectionId = "10000000-0000-4000-8000-000000000002";

describe("trip change schema", () => {
  it("accepts a create with the required fields", () => {
    expect(tripChangeSchema.safeParse({
      entity: "item",
      fields: {
        sectionId, sortOrder: 2, startTime: "13:05", startTimeZone: "Pacific/Auckland", title: "Lunch", type: "meal"
      },
      id,
      op: "create",
    }).success).toBe(true);
  });

  it("rejects a create without required fields", () => {
    expect(tripChangeSchema.safeParse({ entity: "item", fields: { title: "Lunch" }, id, op: "create" }).success).toBe(false);
  });

  it("accepts partial updates, null to clear, and an expected version", () => {
    expect(tripChangeSchema.safeParse({
      entity: "accommodation", expectedVersion: 3, fields: { checkOut: null }, id, op: "update"
    }).success).toBe(true);
  });

  it.each([
    ["an unknown field", { entity: "place", fields: { colour: "red" }, id, op: "update" }],
    ["a column name instead of a field", { entity: "place", fields: { sort_order: 1 }, id, op: "update" }],
    ["an empty update", { entity: "place", fields: {}, id, op: "update" }],
    ["to-do status, which has its own endpoint", { entity: "todo", fields: { status: "done" }, id, op: "update" }],
    ["a trip window, which goes through the date-range flow", { entity: "trip", fields: { startDate: "2030-01-01" }, op: "update" }],
    ["share links, which are not trip content", { entity: "shareLink", fields: { enabled: true }, id, op: "update" }],
    ["a day weather place as a section field, now a link", { entity: "section", fields: { weatherPlaceId: id }, id, op: "update" }],
    ["an insecure resource link", { entity: "resource", fields: { sortOrder: 0, title: "Folder", url: "http://example.com" }, id, op: "create" }],
  ])("rejects %s", (_label, change) => {
    expect(tripChangeSchema.safeParse(change).success).toBe(false);
  });

  it("links and unlinks item places without ids", () => {
    expect(tripChangeSetSchema.safeParse({
      changes: [
        {
          entity: "itemPlace", itemId: id, op: "link", placeId: sectionId, sortOrder: 1
        },
        { entity: "itemPlace", itemId: id, op: "unlink", placeId: sectionId },
      ],
      expectedRevision: 4,
    }).success).toBe(true);
  });

  it("links, re-orders and unlinks a day's weather places without ids", () => {
    expect(tripChangeSetSchema.safeParse({
      changes: [
        {
          entity: "sectionWeatherPlace", op: "link", placeId: id, sectionId, sortOrder: 1
        },
        { entity: "sectionWeatherPlace", op: "unlink", placeId: id, sectionId },
      ],
      expectedRevision: 4,
    }).success).toBe(true);
    expect(tripChangeSchema.safeParse({ entity: "sectionWeatherPlace", op: "link", placeId: id }).success).toBe(false);
  });

  it("checks private-detail fields per category and allows one target", () => {
    const valid = { category: "price", fields: { amount: 120, currency: "EUR" }, placeId: id, sortOrder: 0 };

    expect(tripChangeSchema.safeParse({ entity: "privateDetail", fields: valid, id, op: "create" }).success).toBe(true);
    expect(tripChangeSchema.safeParse({
      entity: "privateDetail", fields: { ...valid, fields: { amount: "a lot" } }, id, op: "create",
    }).success).toBe(false);
    expect(tripChangeSchema.safeParse({
      entity: "privateDetail", fields: { ...valid, sectionId }, id, op: "create",
    }).success).toBe(false);
  });
});

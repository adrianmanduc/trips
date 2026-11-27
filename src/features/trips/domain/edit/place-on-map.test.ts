import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../../fixtures/rich-trip";
import { tripChangeSetSchema } from "../../schema/trip-changes";
import { tripDocumentSchema } from "../../schema/trip-document";

import { placeOnMapChanges } from "./place-on-map";

import type { PlacingTarget } from "./place-on-map";

const parsed = tripDocumentSchema.parse(richTripDocument);
/** The rich trip with its hotel not yet linked to a place. */
const trip = { ...parsed, accommodations: parsed.accommodations.map(({ placeId: _placeId, ...stay }) => stay) };

const newPlaceId = "20000000-0000-4000-8000-000000000001";
const position = { lat: -44.69712345678, lng: 169.13598765432 };
const pin = { coordinateSource: "manual", lat: -44.697123, lng: 169.135988 };
const versions: Record<string, number> = {
  [ids.cafeA]: 3, [ids.coastDrive]: 5, [ids.lodge]: 4, [ids.stop2]: 2,
};

const changesFor = (target: PlacingTarget, from: typeof trip = trip) => placeOnMapChanges({
  newPlaceId, position, target, trip: from, versionOf: (id) => versions[id],
});

describe("placeOnMapChanges", () => {
  it("gives a place the spot as its own coordinates, rounded, at its version", () => {
    expect(changesFor({ name: "Blue Door Cafe", placeId: ids.cafeA, type: "place" })).toEqual([{
      entity: "place", expectedVersion: 3, fields: pin, id: ids.cafeA, op: "update",
    }]);
  });

  it("creates a place for a hotel, from its name and address, and links the hotel to it", () => {
    expect(changesFor({ accommodationId: ids.lodge, name: "Lakeside Lodge", type: "stay" })).toEqual([
      {
        entity: "place",
        fields: {
          ...pin, address: "1 Lakeside Road, Lake Town", kind: "lodging", name: "Lakeside Lodge", sortOrder: trip.places.length,
        },
        id: newPlaceId,
        op: "create",
      },
      {
        entity: "accommodation", expectedVersion: 4, fields: { placeId: newPlaceId }, id: ids.lodge, op: "update",
      },
    ]);
  });

  it("creates a place for a drive's stop and for its start", () => {
    expect(changesFor({
      drivingPlanId: ids.coastDrive, name: "Fruit stand", stopId: ids.stop2, type: "stop",
    })).toEqual([
      expect.objectContaining({ entity: "place", fields: expect.objectContaining({ kind: "stop", name: "Fruit stand" }), op: "create" }),
      {
        entity: "drivingStop", expectedVersion: 2, fields: { placeId: newPlaceId }, id: ids.stop2, op: "update",
      },
    ]);
    expect(changesFor({
      drivingPlanId: ids.coastDrive, end: "origin", name: "Airport", type: "routeEnd",
    })).toEqual([
      expect.objectContaining({ entity: "place", fields: expect.objectContaining({ kind: "other", name: "Airport" }), op: "create" }),
      {
        entity: "drivingPlan", expectedVersion: 5, fields: { originPlaceId: newPlaceId }, id: ids.coastDrive, op: "update",
      },
    ]);
  });

  it("creates a place for a timeline entry, of the entry's kind, and links it", () => {
    expect(changesFor({
      itemId: ids.walk, name: "Glow-worm walk", sectionId: ids.ideas, type: "item",
    })).toEqual([
      expect.objectContaining({
        entity: "place", fields: expect.objectContaining({ kind: "attraction", name: "Glow-worm walk" }), id: newPlaceId, op: "create",
      }),
      {
        entity: "itemPlace", itemId: ids.walk, op: "link", placeId: newPlaceId, sortOrder: 0,
      },
    ]);
  });

  it("keeps Google's id and counts the coordinates as Google's when a lookup found the spot", () => {
    const found = { address: "2 Quay Street, Lake Town", googlePlaceId: "ChIJtestPlaceId0001" };
    const lookedUp = (target: PlacingTarget) => placeOnMapChanges({
      found, newPlaceId, position, target, trip, versionOf: (id) => versions[id],
    });
    const googlePin = { ...pin, coordinateSource: "google_places", googlePlaceId: found.googlePlaceId };

    // A place without an address takes Google's.
    expect(lookedUp({ name: "Blue Door Cafe", placeId: ids.cafeA, type: "place" })).toEqual([{
      entity: "place", expectedVersion: 3, fields: { ...googlePin, address: found.address }, id: ids.cafeA, op: "update",
    }]);
    // A hotel keeps the address the planner wrote.
    expect(lookedUp({ accommodationId: ids.lodge, name: "Lakeside Lodge", type: "stay" })[0]).toMatchObject({
      fields: { ...googlePin, address: "1 Lakeside Road, Lake Town" }, op: "create",
    });
    expect(lookedUp({
      drivingPlanId: ids.coastDrive, name: "Fruit stand", stopId: ids.stop2, type: "stop",
    })[0]).toMatchObject({ fields: { ...googlePin, address: found.address, name: "Fruit stand" }, op: "create" });

    for (const changes of [
      lookedUp({ name: "Blue Door Cafe", placeId: ids.cafeA, type: "place" }),
      lookedUp({ accommodationId: ids.lodge, name: "Lakeside Lodge", type: "stay" }),
    ]) {
      expect(tripChangeSetSchema.safeParse({ changes, expectedRevision: null }).success).toBe(true);
    }
  });

  it("links a record to a place that is already at the spot, creating none", () => {
    const linked = (target: PlacingTarget) => placeOnMapChanges({
      linkTo: ids.cafeA, newPlaceId, position, target, trip, versionOf: (id) => versions[id],
    });

    expect(linked({ accommodationId: ids.lodge, name: "Lakeside Lodge", type: "stay" })).toEqual([{
      entity: "accommodation", expectedVersion: 4, fields: { placeId: ids.cafeA }, id: ids.lodge, op: "update",
    }]);
    expect(linked({
      itemId: ids.walk, name: "Glow-worm walk", sectionId: ids.ideas, type: "item",
    })).toEqual([{
      entity: "itemPlace", itemId: ids.walk, op: "link", placeId: ids.cafeA, sortOrder: 0,
    }]);
  });

  it("puts a created place where it is told to in the list", () => {
    const [created] = placeOnMapChanges({
      newPlaceId, position, sortOrder: 99, target: { accommodationId: ids.lodge, name: "Lakeside Lodge", type: "stay" }, trip, versionOf: () => undefined,
    });

    expect(created).toMatchObject({ fields: { sortOrder: 99 }, op: "create" });
  });

  it("builds changes the change set accepts", () => {
    const targets: PlacingTarget[] = [
      { name: "Blue Door Cafe", placeId: ids.cafeA, type: "place" },
      { accommodationId: ids.lodge, name: "Lakeside Lodge", type: "stay" },
      {
        drivingPlanId: ids.coastDrive, name: "Fruit stand", stopId: ids.stop2, type: "stop",
      },
      {
        drivingPlanId: ids.coastDrive, end: "origin", name: "Airport", type: "routeEnd",
      },
      {
        itemId: ids.walk, name: "Glow-worm walk", sectionId: ids.ideas, type: "item",
      },
    ];

    for (const target of targets) {
      expect(tripChangeSetSchema.safeParse({ changes: changesFor(target), expectedRevision: null }).success).toBe(true);
    }
  });

  it("changes nothing when the record has gone", () => {
    const gone = "30000000-0000-4000-8000-000000000000";

    expect(changesFor({ name: "Gone", placeId: gone, type: "place" })).toEqual([]);
    expect(changesFor({ accommodationId: gone, name: "Gone", type: "stay" })).toEqual([]);
    expect(changesFor({
      drivingPlanId: ids.coastDrive, name: "Gone", stopId: gone, type: "stop",
    })).toEqual([]);
    expect(changesFor({
      itemId: gone, name: "Gone", sectionId: ids.ideas, type: "item",
    })).toEqual([]);
  });
});

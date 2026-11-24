import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { directionsLink, groupDrivesByRental } from "./driving-guide";

const trip = tripDocumentSchema.parse(richTripDocument);

describe("groupDrivesByRental", () => {
  it("puts each drive under the rental in use on its first day", () => {
    const groups = groupDrivesByRental(trip);

    expect(groups.map((group) => group.rental?.id ?? null)).toEqual([ids.carRental]);
    expect(groups[0].drives.map((drive) => drive.plan.id)).toEqual([ids.coastDrive]);
    expect(groups[0].drives[0].sectionIds).toEqual([ids.day1]);
  });

  it("collects drives outside every rental's dates as other drives", () => {
    const groups = groupDrivesByRental({ ...trip, carRentals: [] });

    expect(groups).toHaveLength(1);
    expect(groups[0].rental).toBeNull();
  });
});

describe("directionsLink", () => {
  it("routes from the start through the stops to the end", () => {
    const link = new URL(directionsLink(trip.drivingPlans[0], trip.places) ?? "");

    expect(link.searchParams.get("origin")).toBe("Airport");
    expect(link.searchParams.get("waypoints")?.split("|")).toHaveLength(2);
    expect(link.searchParams.get("travelmode")).toBe("driving");
  });
});

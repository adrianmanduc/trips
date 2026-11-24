import { describe, expect, it } from "vitest";

import { ACCESS_LEVEL_PERMISSIONS } from "@/features/access/permissions";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { projectShareable, projectTrip } from "./project-trip";

const trip = tripDocumentSchema.parse(richTripDocument);
const full = new Set(ACCESS_LEVEL_PERMISSIONS.full);
const highlights = new Set(ACCESS_LEVEL_PERMISSIONS.highlights);

describe("projectTrip", () => {
  it("gives Full trip viewers everything", () => {
    const projected = projectTrip(trip, full);

    expect(projected).toEqual({ content: "complete", trip });
    expect(JSON.stringify(projected)).toContain("SENTINEL-PRICE");
  });

  it("gives Highlights viewers no private value and no resources", () => {
    const projected = projectTrip(trip, highlights);
    const serialized = JSON.stringify(projected);

    expect(projected.content).toBe("shareable");
    expect(serialized).not.toContain("SENTINEL");
    expect(serialized).not.toContain("reservationUrl");
    expect(serialized).not.toContain("bookingNote");
    expect(serialized).not.toContain("\"sensitive\"");
    expect(serialized).not.toContain("\"resources\"");
  });

  it("never names an access level", () => {
    for (const permissions of [full, highlights]) {
      const serialized = JSON.stringify(projectTrip(trip, permissions));

      expect(serialized).not.toMatch(/highlights|"full"/i);
    }
  });
});

describe("projectShareable", () => {
  it("keeps shareable content and the shape of the trip", () => {
    const shared = projectShareable(trip);

    expect(shared.sections).toHaveLength(trip.sections.length);
    expect(shared.sections[1].bookings).toEqual([{ id: ids.boatBooking, name: "Boat cruise", status: "booked_paid" }]);
    expect(shared.sections[1].notes.map((note) => note.id)).toEqual([ids.dayNote, ids.itemNote]);
    expect(shared.accommodations[0]).toMatchObject({ address: "1 Lakeside Road, Lake Town", name: "Lakeside Lodge" });
    expect(shared.todos.map((todo) => todo.id)).toEqual([ids.visaTodo]);
  });

  it("keeps a rental's company, vehicle, ends and links, but not its status, notes or reservation link", () => {
    const shared = projectShareable(trip);

    expect(shared.rentsCar).toBe(true);
    expect(shared.carRentals).toEqual([{
      company: "Lakes Car Hire",
      dropOff: trip.carRentals[0].dropOff,
      id: ids.carRental,
      links: trip.carRentals[0].links,
      pickUp: trip.carRentals[0].pickUp,
      vehicle: "Compact SUV or similar",
    }]);
  });

  it("drops to-do categories that would only hold hidden tasks", () => {
    expect(projectShareable(trip).todoCategories.map((category) => category.id)).toEqual([ids.documents]);
  });
});

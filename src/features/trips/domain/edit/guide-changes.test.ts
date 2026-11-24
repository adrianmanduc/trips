import { describe, expect, it } from "vitest";

import {
  driveChanges, driveProblem, driveRenumbersStops, driveValuesOf, hotelChanges, hotelProblem, hotelValuesOf,
  newStop, placeChanges, placeProblem, placeValuesOf, rentalChanges, rentalProblem, rentalValuesOf
} from "./guide-changes";
import { recordChange } from "./record-changes";

import type {
  TripAccommodation, TripCarRental, TripDrivingPlan, TripPlace
} from "../../schema/trip-document";

const hotel: TripAccommodation = {
  checkIn: "2027-01-02",
  checkOut: "2027-01-04",
  id: "h1",
  links: [{ label: "Directions", url: "https://example.test/dir" }],
  name: "Lakeside Lodge",
  parking: "Free on site",
};

const rental: TripCarRental = {
  company: "Apex",
  dropOff: { date: "2027-01-10" },
  id: "r1",
  links: [],
  pickUp: { date: "2027-01-01", time: "10:00" },
};

const plan: TripDrivingPlan = {
  id: "d1",
  links: [],
  stops: [
    { id: "s1", label: "Lookout", optional: false },
    { id: "s2", label: "Bakery", optional: true },
  ],
  title: "Coast road",
};

const place: TripPlace = {
  id: "p1", kind: "cafe", links: [], mealTypes: ["Breakfast"], name: "Blue Door",
};

const versionOf = (id: string) => ({ s1: 3, s2: 5 } as Record<string, number>)[id];

describe("recordChange", () => {
  it("creates with only the fields that are set, and sends cleared lists as []", () => {
    expect(recordChange({
      after: { links: [], name: " Inn ", note: "" }, before: null, entity: "accommodation", id: "x", sortOrder: 2,
    })).toEqual([{
      entity: "accommodation", fields: { links: [], name: "Inn", sortOrder: 2 }, id: "x", op: "create",
    }]);
    expect(recordChange({
      after: { links: [] }, before: { links: [{ url: "https://a.test" }] }, entity: "place", id: "p",
    })[0]).toMatchObject({ fields: { links: [] } });
  });
});

describe("hotels", () => {
  it("updates only what changed and clears emptied fields", () => {
    const values = { ...hotelValuesOf(hotel), breakfast: "Included", parking: "" };

    expect(hotelChanges({
      hotel, id: "h1", nights: [], sortOrder: 0, values, version: 2,
    })).toEqual([{
      entity: "accommodation", expectedVersion: 2, fields: { breakfast: "Included", parking: null }, id: "h1", op: "update",
    }]);
  });

  it("creates a hotel and makes it the hotel of the stay's other nights", () => {
    const values = {
      ...hotelValuesOf(null, { checkIn: "2027-01-02", checkOut: "2027-01-04" }), name: "Harbour Inn",
    };
    const changes = hotelChanges({
      hotel: null, id: "h2", nights: [{ id: "day1", version: 7 }, { id: "day2" }], sortOrder: 3, values,
    });

    expect(changes[0]).toEqual({
      entity: "accommodation",
      fields: {
        checkIn: "2027-01-02", checkOut: "2027-01-04", links: [], name: "Harbour Inn", sortOrder: 3,
      },
      id: "h2",
      op: "create",
    });
    expect(changes.slice(1)).toEqual([
      {
        entity: "section", expectedVersion: 7, fields: { accommodationId: "h2" }, id: "day1", op: "update",
      },
      {
        entity: "section", fields: { accommodationId: "h2" }, id: "day2", op: "update",
      },
    ]);
  });

  it("checks the name, the dates and the links", () => {
    expect(hotelProblem(hotelValuesOf(null))).toBe("nameRequired");
    expect(hotelProblem({ ...hotelValuesOf(hotel), checkOut: "2027-01-02" })).toBe("checkOutBeforeCheckIn");
    expect(hotelProblem({ ...hotelValuesOf(hotel), reservationUrl: "booking.test" })).toBe("reservationInvalid");
  });
});

describe("rental cars", () => {
  it("maps pick-up and drop-off to the change fields", () => {
    const values = { ...rentalValuesOf(rental), dropOffLocation: "Airport", pickUpTime: "" };

    expect(rentalChanges({
      id: "r1", rental, sortOrder: 0, values,
    })).toEqual([{
      entity: "carRental", fields: { dropOffLocation: "Airport", pickUpTime: null }, id: "r1", op: "update",
    }]);
  });

  it("never returns the car before it was collected", () => {
    expect(rentalProblem({ ...rentalValuesOf(rental), dropOffDate: "2026-12-31" })).toBe("dropOffBeforePickUp");
    expect(rentalProblem({
      ...rentalValuesOf(rental), dropOffDate: "2027-01-01", dropOffTime: "09:00",
    })).toBe("dropOffBeforePickUp");
    expect(rentalProblem({ ...rentalValuesOf(rental), dropOffDate: "" })).toBe("dropOffDateRequired");
    expect(rentalProblem(rentalValuesOf(rental))).toBeNull();
  });
});

describe("drives", () => {
  it("edits a stop in place with its version when the order stays", () => {
    const values = driveValuesOf(plan);
    values.stops[1] = { ...values.stops[1], parkingTip: "Street parking" };

    expect(driveRenumbersStops(plan, values)).toBe(false);
    expect(driveChanges({
      id: "d1", plan, sortOrder: 0, values, versionOf,
    })).toEqual([{
      entity: "drivingStop", expectedVersion: 5, fields: { parkingTip: "Street parking" }, id: "s2", op: "update",
    }]);
  });

  it("deletes, adds and renumbers stops when the list changes", () => {
    const added = { ...newStop(), label: "Beach" };
    const values = { ...driveValuesOf(plan), stops: [driveValuesOf(plan).stops[1], added] };

    expect(driveRenumbersStops(plan, values)).toBe(true);
    expect(driveChanges({
      id: "d1", plan, sortOrder: 0, values, versionOf,
    })).toEqual([
      {
        entity: "drivingStop", expectedVersion: 3, id: "s1", op: "delete",
      },
      { entity: "drivingStop", fields: { sortOrder: 0 }, id: "s2", op: "update" },
      {
        entity: "drivingStop", fields: { label: "Beach", optional: false, planId: "d1", sortOrder: 1 }, id: added.id, op: "create",
      },
    ]);
  });

  it("creates a drive with its stops and sets it as the chosen day's drive", () => {
    const stop = { ...newStop(), label: "Lookout" };
    const values = {
      ...driveValuesOf(null, "day3"), stops: [stop], title: "Pass road",
    };
    const changes = driveChanges({
      id: "d2", plan: null, sortOrder: 1, values, versionOf: () => 9,
    });

    expect(changes.map((change) => [change.entity, change.op])).toEqual([
      ["drivingPlan", "create"], ["drivingStop", "create"], ["section", "update"],
    ]);
    expect(changes[2]).toEqual({
      entity: "section", expectedVersion: 9, fields: { drivingPlanId: "d2" }, id: "day3", op: "update",
    });
  });

  it("needs a name for the drive and each stop", () => {
    expect(driveProblem(driveValuesOf(null))).toBe("titleRequired");
    expect(driveProblem({ ...driveValuesOf(plan), stops: [newStop()] })).toBe("stopLabelRequired");
  });
});

describe("places", () => {
  it("pins the place from a new Maps link", () => {
    const values = { ...placeValuesOf(place), mapsUrl: "https://www.google.com/maps/place/Blue+Door/@-45.03,168.66,17z" };
    const [change] = placeChanges({
      id: "p1", place, sortOrder: 0, values,
    });

    expect(change).toMatchObject({
      fields: {
        coordinateSource: "maps_url", lat: -45.03, lng: 168.66, mapsUrl: values.mapsUrl,
      },
      op: "update",
    });
  });

  it("unpins coordinates that came from a Maps link when the link is removed", () => {
    const pinned: TripPlace = {
      ...place, coordinateSource: "maps_url", coordinates: { lat: -45, lng: 168 }, mapsUrl: "https://maps.test/p",
    };

    expect(placeChanges({
      id: "p1", place: pinned, sortOrder: 0, values: { ...placeValuesOf(pinned), mapsUrl: "" },
    })[0]).toMatchObject({
      fields: {
        coordinateSource: null, lat: null, lng: null, mapsUrl: null,
      },
    });
    // An unrelated edit leaves the pin alone.
    expect(placeChanges({
      id: "p1", place: pinned, sortOrder: 0, values: { ...placeValuesOf(pinned), notes: "Book ahead" },
    })[0]).toMatchObject({ fields: { notes: "Book ahead" } });
    expect(Object.keys((placeChanges({
      id: "p1", place: pinned, sortOrder: 0, values: { ...placeValuesOf(pinned), notes: "Book ahead" },
    })[0] as { fields: object }).fields)).toEqual(["notes"]);
  });

  it("drops empty meal types and requires https Maps links", () => {
    expect(placeChanges({
      id: "p9", place: null, sortOrder: 4, values: { ...placeValuesOf(null), mealTypes: ["Dinner", " "], name: "Harbour Kitchen" },
    })).toEqual([{
      entity: "place",
      fields: {
        kind: "restaurant", links: [], mealTypes: ["Dinner"], name: "Harbour Kitchen", sortOrder: 4
      },
      id: "p9",
      op: "create",
    }]);
    expect(placeProblem({ ...placeValuesOf(place), mapsUrl: "http://maps.test" })).toBe("mapsLinkInvalid");
  });
});

import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { describeDayDetail, timelineRows } from "./day-detail";
import { projectShareable } from "./project-trip";

const trip = tripDocumentSchema.parse(richTripDocument);

describe("describeDayDetail", () => {
  it("resolves the day's stay, drive, places, notes and to-dos", () => {
    const day = describeDayDetail(trip, ids.day1);

    expect(day?.stay?.id).toBe(ids.lodge);
    expect(day?.drivingPlan?.id).toBe(ids.coastDrive);
    expect(day?.parkingPlace?.id).toBe(ids.carPark);
    expect(day?.weatherPlaces.map((place) => place.id)).toEqual([ids.lakeTown, ids.hillTown]);
    expect(day?.timeline.map((entry) => entry.item.id)).toEqual([ids.flight, ids.lunchSlot, ids.drive]);

    const lunch = day?.timeline.find((entry) => entry.item.id === ids.lunchSlot);

    expect(lunch?.places.map((place) => place.id)).toEqual([ids.cafeA, ids.cafeB, ids.cafeC]);
    expect(lunch?.notes.map((note) => note.id)).toEqual([ids.itemNote]);
    // Item notes are shown with their item, not again among the day's notes.
    expect(day?.notes.map((note) => note.id)).toEqual([ids.dayNote, ids.privateDayNote]);
    expect(day?.todos.map((todo) => todo.sectionId)).toEqual([ids.day1]);
  });

  it("lists weather places in order and skips ids that match no place", () => {
    const reordered = {
      ...trip,
      sections: trip.sections.map((section) => (section.id === ids.day1
        ? { ...section, weatherPlaceIds: [ids.hillTown, "10000000-0000-4000-8000-999999999999", ids.lakeTown] }
        : section)),
    };

    expect(describeDayDetail(reordered, ids.day1)?.weatherPlaces.map((place) => place.id))
      .toEqual([ids.hillTown, ids.lakeTown]);
    expect(describeDayDetail(trip, ids.day2)?.weatherPlaces).toEqual([]);
  });

  it("keeps private content out when given the shareable view", () => {
    const day = describeDayDetail(projectShareable(trip), ids.day1);

    expect(day?.notes.map((note) => note.id)).toEqual([ids.dayNote]);
    expect(JSON.stringify(day)).not.toContain("SENTINEL");
  });

  it("returns null for a day that is not in the trip", () => {
    expect(describeDayDetail(trip, "10000000-0000-4000-8000-999999999999")).toBeNull();
  });
});

describe("timelineRows", () => {
  /** The fixture's lunch entry, to copy as another non-flight entry. */
  const lunchEntry = () => {
    const entry = trip.sections.flatMap((section) => section.items).find((item) => item.id === ids.lunchSlot);

    if (!entry) {
      throw new Error("The fixture has no lunch entry");
    }

    return entry;
  };

  const rowsOf = (sectionId: string, source = trip) => {
    const day = describeDayDetail(source, sectionId);

    return day ? timelineRows(day).map((row) => (row.row === "item" ? row.item.id : `${row.kind}`)) : [];
  };

  it("places a timed pick-up after the last item that starts before it, counting an overnight flight from its arrival", () => {
    // Flight lands 13:20, lunch ~12:30, the drive has no time: the 13:50 pick-up follows the flight and lunch.
    expect(rowsOf(ids.day1)).toEqual([ids.flight, ids.lunchSlot, "pickUp", ids.drive]);
  });

  it("puts a drop-off without a time before the day's closing flights", () => {
    const withoutTime = {
      ...trip,
      carRentals: trip.carRentals.map((rental) => ({ ...rental, dropOff: { ...rental.dropOff, time: undefined } })),
      sections: trip.sections.map((section) => (section.id === ids.day3
        ? { ...section, items: [{ ...trip.sections[1].items[0], id: "10000000-0000-4000-8000-0000000000f1" }] }
        : section)),
    };

    expect(rowsOf(ids.day3, withoutTime)).toEqual(["dropOff", "10000000-0000-4000-8000-0000000000f1"]);
  });

  it("puts a pick-up without a time after the day's last flight, even when the day doesn't open with it", () => {
    // Check out of the hotel, fly, then collect the car.
    const checkout = { ...lunchEntry(), id: "10000000-0000-4000-8000-0000000000f2" };
    const untimed = {
      ...trip,
      carRentals: trip.carRentals.map((rental) => ({ ...rental, pickUp: { ...rental.pickUp, time: undefined } })),
      sections: trip.sections.map((section) => (section.id === ids.day1 ? { ...section, items: [checkout, ...section.items] } : section)),
    };

    expect(rowsOf(ids.day1, untimed)).toEqual([checkout.id, ids.flight, "pickUp", ids.lunchSlot, ids.drive]);
  });

  it("puts a drop-off without a time before the day's first flight, even when the day goes on after it", () => {
    // Return the car, fly, then dinner where the flight lands.
    const flight = { ...trip.sections[1].items[0], id: "10000000-0000-4000-8000-0000000000f1" };
    const dinner = { ...lunchEntry(), id: "10000000-0000-4000-8000-0000000000f3" };
    const untimed = {
      ...trip,
      carRentals: trip.carRentals.map((rental) => ({ ...rental, dropOff: { ...rental.dropOff, time: undefined } })),
      sections: trip.sections.map((section) => (section.id === ids.day3 ? { ...section, items: [flight, dinner] } : section)),
    };

    expect(rowsOf(ids.day3, untimed)).toEqual(["dropOff", flight.id, dinner.id]);
  });

  it("shows no car events, drives or parking for a trip without a rental car", () => {
    const day = describeDayDetail({ ...trip, rentsCar: false }, ids.day1);

    expect(day?.carEvents).toEqual([]);
    expect(day?.drivingPlan).toBeNull();
    expect(day?.parkingPlace).toBeNull();
    expect(day?.selfDrive).toBe(false);
  });
});

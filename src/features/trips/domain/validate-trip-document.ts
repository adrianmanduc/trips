import { compareDates, daysBetween, isRealDate } from "@/utils/calendar-dates";

import { MAX_ISSUES } from "./document-issues";
import { isValidTimeZone, resolveLocalTime } from "./local-time";

import type { TripDocumentIssue, TripDocumentIssueCode } from "./document-issues";
import type { LocalDateTime, TripDocument } from "../schema/trip-document";

type EntityType =
  | "section" | "item" | "bookingItem" | "note" | "place" | "accommodation" | "drivingPlan"
  | "carRental" | "stop" | "todoCategory" | "todo" | "resource" | "sensitive";

/** The longest trip, in days between start and end. */
export const MAX_WINDOW_DAYS = 366;

let supportedCurrencies: Set<string> | undefined;

function isKnownCurrency(code: string): boolean {
  supportedCurrencies ??= new Set(Intl.supportedValuesOf("currency"));

  return supportedCurrencies.has(code);
}

/**
 * Checks what the schema cannot: unique ids, references, real dates, time
 * zones and local times, currencies, day order and the trip window. Expects a
 * document that already passed `tripDocumentSchema`.
 */
export function validateTripDocument(document: TripDocument): TripDocumentIssue[] {
  const issues: TripDocumentIssue[] = [];
  const add = (code: TripDocumentIssueCode, path: string) => {
    if (issues.length < MAX_ISSUES) {
      issues.push({ code, path });
    }
  };

  // ---- ids -----------------------------------------------------------------

  const types = new Map<string, EntityType>();
  const register = (id: string, type: EntityType, path: string) => {
    if (types.has(id) || id === document.id) {
      add("duplicate_id", `${path}.id`);
      return;
    }

    types.set(id, type);
  };

  document.sections.forEach((section, s) => {
    register(section.id, "section", `sections[${s}]`);
    section.items.forEach((item, i) => register(item.id, "item", `sections[${s}].items[${i}]`));
    section.bookings.forEach((booking, b) => register(booking.id, "bookingItem", `sections[${s}].bookings[${b}]`));
    section.notes.forEach((note, n) => register(note.id, "note", `sections[${s}].notes[${n}]`));
  });
  document.planningNotes.forEach((note, n) => register(note.id, "note", `planningNotes[${n}]`));
  document.places.forEach((place, p) => register(place.id, "place", `places[${p}]`));
  document.accommodations.forEach((stay, a) => register(stay.id, "accommodation", `accommodations[${a}]`));
  document.drivingPlans.forEach((plan, d) => {
    register(plan.id, "drivingPlan", `drivingPlans[${d}]`);
    plan.stops.forEach((stop, t) => register(stop.id, "stop", `drivingPlans[${d}].stops[${t}]`));
  });
  document.carRentals.forEach((rental, r) => register(rental.id, "carRental", `carRentals[${r}]`));
  document.todoCategories.forEach((category, c) => register(category.id, "todoCategory", `todoCategories[${c}]`));
  document.todos.forEach((todo, t) => register(todo.id, "todo", `todos[${t}]`));
  document.resources.forEach((resource, r) => register(resource.id, "resource", `resources[${r}]`));
  document.sensitive.forEach((detail, d) => register(detail.id, "sensitive", `sensitive[${d}]`));

  const expect = (id: string | undefined, type: EntityType, path: string) => {
    if (id !== undefined && types.get(id) !== type) {
      add("unknown_reference", path);
    }
  };

  // ---- dates and zones -------------------------------------------------------

  const checkDate = (value: string | undefined, path: string) => {
    if (value !== undefined && !isRealDate(value)) {
      add("invalid_date", path);
      return false;
    }

    return value !== undefined;
  };

  const checkZone = (value: string | undefined, path: string) => {
    if (value !== undefined && !isValidTimeZone(value)) {
      add("invalid_time_zone", path);
      return false;
    }

    return true;
  };

  checkZone(document.timeZone, "timeZone");

  let windowStart: string | null = null;
  let windowEnd: string | null = null;
  const window = document.travelWindow;

  if (window && "startDate" in window) {
    const startOk = checkDate(window.startDate, "travelWindow.startDate");
    const endOk = checkDate(window.endDate, "travelWindow.endDate");

    if (startOk && endOk) {
      if (compareDates(window.endDate, window.startDate) < 0) {
        add("end_before_start", "travelWindow.endDate");
      } else if (daysBetween(window.startDate, window.endDate) > MAX_WINDOW_DAYS) {
        add("window_too_long", "travelWindow.endDate");
      } else {
        windowStart = window.startDate;
        windowEnd = window.endDate;
      }
    }
  }

  // ---- days ------------------------------------------------------------------

  const seenDates = new Set<string>();
  let previousDate: string | null = null;

  document.sections.forEach((section, s) => {
    const path = `sections[${s}]`;

    if (section.date !== undefined && checkDate(section.date, `${path}.date`)) {
      if (!document.travelWindow || !("startDate" in document.travelWindow)) {
        add("dated_day_without_dates", `${path}.date`);
      } else if (windowStart && windowEnd && (section.date < windowStart || section.date > windowEnd)) {
        add("date_outside_window", `${path}.date`);
      }

      if (seenDates.has(section.date)) {
        add("duplicate_date", `${path}.date`);
      } else if (previousDate && compareDates(section.date, previousDate) < 0) {
        add("dates_out_of_order", `${path}.date`);
      }

      seenDates.add(section.date);
      previousDate = section.date;
    }

    expect(section.drivingPlanId, "drivingPlan", `${path}.drivingPlanId`);
    expect(section.accommodationId, "accommodation", `${path}.accommodationId`);
    const weatherPlaces = new Set<string>();

    section.weatherPlaceIds.forEach((placeId, w) => {
      if (weatherPlaces.has(placeId)) {
        add("duplicate_reference", `${path}.weatherPlaceIds[${w}]`);
      } else {
        expect(placeId, "place", `${path}.weatherPlaceIds[${w}]`);
      }

      weatherPlaces.add(placeId);
    });
    expect(section.parkingPlaceId, "place", `${path}.parkingPlaceId`);
    checkDate(section.details.weather?.forecastDate, `${path}.details.weather.forecastDate`);

    const itemIds = new Set(section.items.map((item) => item.id));

    section.items.forEach((item, i) => {
      const itemPath = `${path}.items[${i}]`;

      item.placeIds.forEach((placeId, p) => expect(placeId, "place", `${itemPath}.placeIds[${p}]`));
      expect(item.accommodationId, "accommodation", `${itemPath}.accommodationId`);
      expect(item.drivingPlanId, "drivingPlan", `${itemPath}.drivingPlanId`);

      const start = checkLocalDateTime(item.start, `${itemPath}.start`, section.date, document.timeZone, add, checkDate, checkZone);
      const end = checkLocalDateTime(item.end, `${itemPath}.end`, section.date, document.timeZone, add, checkDate, checkZone);

      if (start !== null && end !== null && end < start) {
        add("end_before_start", `${itemPath}.end`);
      }

      // An end date needs a start date (a time alone does not place the item on a day).
      if (item.end?.date !== undefined && item.start?.date === undefined) {
        add("required", `${itemPath}.start.date`);
      }
    });

    section.notes.forEach((note, n) => {
      if (note.itemId !== undefined && !itemIds.has(note.itemId)) {
        add(types.get(note.itemId) === "item" ? "note_item_other_day" : "unknown_reference", `${path}.notes[${n}].itemId`);
      }
    });
  });

  document.planningNotes.forEach((note, n) => {
    if (note.itemId !== undefined) {
      add(types.get(note.itemId) === "item" ? "note_item_other_day" : "unknown_reference", `planningNotes[${n}].itemId`);
    }
  });

  // ---- guides ----------------------------------------------------------------

  // Coordinates record where they came from, so a later geocoding pass knows what it may overwrite.
  document.places.forEach((place, p) => {
    if (place.coordinates && !place.coordinateSource) {
      add("required", `places[${p}].coordinateSource`);
    }
  });

  document.accommodations.forEach((stay, a) => {
    const path = `accommodations[${a}]`;

    expect(stay.placeId, "place", `${path}.placeId`);
    const checkInOk = checkDate(stay.checkIn, `${path}.checkIn`);
    const checkOutOk = checkDate(stay.checkOut, `${path}.checkOut`);
    checkDate(stay.freeCancellationUntil, `${path}.freeCancellationUntil`);

    if (checkInOk && checkOutOk && stay.checkIn && stay.checkOut && compareDates(stay.checkOut, stay.checkIn) <= 0) {
      add("end_before_start", `${path}.checkOut`);
    }
  });

  document.drivingPlans.forEach((plan, d) => {
    const path = `drivingPlans[${d}]`;

    expect(plan.origin?.placeId, "place", `${path}.origin.placeId`);
    expect(plan.destination?.placeId, "place", `${path}.destination.placeId`);
    plan.stops.forEach((stop, t) => expect(stop.placeId, "place", `${path}.stops[${t}].placeId`));
  });

  document.carRentals.forEach((rental, r) => {
    const path = `carRentals[${r}]`;

    expect(rental.pickUp.placeId, "place", `${path}.pickUp.placeId`);
    expect(rental.dropOff.placeId, "place", `${path}.dropOff.placeId`);
    const pickUpOk = checkDate(rental.pickUp.date, `${path}.pickUp.date`);
    const dropOffOk = checkDate(rental.dropOff.date, `${path}.dropOff.date`);

    if (pickUpOk && dropOffOk) {
      const order = compareDates(rental.dropOff.date, rental.pickUp.date);

      if (order < 0) {
        add("end_before_start", `${path}.dropOff.date`);
      } else if (order === 0 && rental.pickUp.time && rental.dropOff.time && rental.dropOff.time <= rental.pickUp.time) {
        // `HH:MM` strings sort like the times they name.
        add("end_before_start", `${path}.dropOff.time`);
      }
    }
  });

  document.todos.forEach((todo, t) => {
    const path = `todos[${t}]`;

    expect(todo.sectionId, "section", `${path}.sectionId`);
    expect(todo.categoryId, "todoCategory", `${path}.categoryId`);
    checkDate(todo.dueDate, `${path}.dueDate`);

    if (todo.status === "done" && todo.completedAt === undefined) {
      add("done_without_completion", `${path}.completedAt`);
    }
  });

  document.sensitive.forEach((detail, d) => {
    const path = `sensitive[${d}]`;

    if (detail.target) {
      expect(detail.target.id, detail.target.type, `${path}.target.id`);
    }

    if (detail.category === "price" && !isKnownCurrency(detail.fields.currency)) {
      add("invalid_currency", `${path}.fields.currency`);
    }

    if (detail.category === "budget_settings") {
      // One per trip, belonging to the trip itself.
      if (detail.target || document.sensitive.findIndex((other) => other.category === "budget_settings") !== d) {
        add("invalid_budget_settings", path);
      }

      if (![detail.fields.baseCurrency, ...Object.keys(detail.fields.rates)].every(isKnownCurrency)) {
        add("invalid_currency", `${path}.fields`);
      }
    }
  });

  return issues;
}

/**
 * Checks one local date-time and returns its instant (ms) when it is fully
 * specified and unambiguous, so start and end can be compared across zones.
 */
function checkLocalDateTime(
  value: LocalDateTime | undefined,
  path: string,
  sectionDate: string | undefined,
  tripZone: string,
  add: (code: TripDocumentIssueCode, path: string) => void,
  checkDate: (value: string | undefined, path: string) => boolean,
  checkZone: (value: string | undefined, path: string) => boolean,
): number | null {
  if (!value) {
    return null;
  }

  const dateOk = checkDate(value.date, `${path}.date`);
  const zoneOk = checkZone(value.timeZone, `${path}.timeZone`);
  const date = dateOk ? value.date : sectionDate;
  const zone = value.timeZone ?? tripZone;

  if (!date || !value.time || !zoneOk || !isValidTimeZone(zone)) {
    return null;
  }

  const resolved = resolveLocalTime(date, value.time, zone);

  if (resolved.kind === "nonexistent") {
    add("nonexistent_local_time", `${path}.time`);
    return null;
  }

  if (resolved.kind === "ambiguous") {
    add("ambiguous_local_time", `${path}.time`);
    return null;
  }

  return resolved.instant.getTime();
}

import { TRIP_SCHEMA_VERSION } from "../../schema/trip-document";

import { SENSITIVE_TARGET_COLUMNS } from "./trip-snapshot";

import type { SnapshotRow, TripSnapshot } from "./trip-snapshot";

import type {
  DayDetails,
  LocalDateTime,
  TripDocument,
  TripNote,
  TripRentalEnd,
  TripSensitive,
} from "../../schema/trip-document";
import type { Json } from "@/types/database";

/**
 * Converts between Trip JSON documents (camelCase, nested, array order) and
 * database snapshots (snake_case rows, sort_order, explicit nulls).
 *
 * The two are lossless for trip content. Account data is not part of a
 * document: `completed_by` is dropped on export and sent as null on import.
 */

const orNull = <T>(value: T | undefined): T | null => value ?? null;

/** Drops undefined values so exported JSON has no empty keys. */
function defined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

const optional = <T>(value: T | null | undefined): T | undefined => value ?? undefined;

/** The database returns `time` columns as `HH:MM:SS`. */
const toLocalTime = (value: string | null): string | undefined => (value ? value.slice(0, 5) : undefined);

function toLocalDateTime(date: string | null, time: string | null, timeZone: string | null): LocalDateTime | undefined {
  if (!date && !time && !timeZone) {
    return undefined;
  }

  return defined({ date: optional(date), time: toLocalTime(time), timeZone: optional(timeZone) });
}

function rentalEndFromRow(
  date: string,
  time: string | null,
  location: string | null,
  placeId: string | null,
): TripRentalEnd {
  return defined({ date, location: optional(location), placeId: optional(placeId), time: toLocalTime(time) });
}

const bySortOrder = <T extends { sort_order: number }>(rows: readonly T[]) =>
  [...rows].sort((a, b) => a.sort_order - b.sort_order);

function groupBy<T, K>(rows: readonly T[], key: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();

  for (const row of rows) {
    const k = key(row);
    groups.set(k, [...(groups.get(k) ?? []), row]);
  }

  return groups;
}

// ---------------------------------------------------------------------------
// Document → snapshot
// ---------------------------------------------------------------------------

function noteRow(note: TripNote, sectionId: string | null, index: number): SnapshotRow<"trip_notes"> {
  return {
    id: note.id,
    item_id: orNull(note.itemId),
    kind: note.kind,
    section_id: sectionId,
    sort_order: index,
    text: note.text,
    visibility: note.visibility,
  };
}

function privateDetailRow(detail: TripSensitive, index: number): SnapshotRow<"trip_private_details"> {
  const targets: Record<(typeof SENSITIVE_TARGET_COLUMNS)[keyof typeof SENSITIVE_TARGET_COLUMNS], string | null> = {
    accommodation_id: null,
    booking_item_id: null,
    car_rental_id: null,
    driving_plan_id: null,
    item_id: null,
    place_id: null,
    section_id: null,
  };

  if (detail.target) {
    targets[SENSITIVE_TARGET_COLUMNS[detail.target.type]] = detail.target.id;
  }

  return {
    category: detail.category,
    fields: detail.fields as NonNullable<Json>,
    id: detail.id,
    sort_order: index,
    ...targets,
  };
}

export function documentToSnapshot(document: TripDocument): TripSnapshot {
  const window = document.travelWindow;
  const exact = window && "startDate" in window ? window : undefined;
  const month = window && "month" in window ? window : undefined;

  const snapshot: TripSnapshot = {
    accommodations: document.accommodations.map((stay, index) => ({
      address: orNull(stay.address),
      area: orNull(stay.area),
      breakfast: orNull(stay.breakfast),
      check_in_date: orNull(stay.checkIn),
      check_in_window: orNull(stay.checkInWindow),
      check_out_date: orNull(stay.checkOut),
      check_out_window: orNull(stay.checkOutWindow),
      facilities: orNull(stay.facilities),
      free_cancellation_until: orNull(stay.freeCancellationUntil),
      id: stay.id,
      kitchen: orNull(stay.kitchen),
      links: stay.links as NonNullable<Json>,
      name: stay.name,
      note: orNull(stay.note),
      parking: orNull(stay.parking),
      place_id: orNull(stay.placeId),
      reservation_url: orNull(stay.reservationUrl),
      sort_order: index,
      status: orNull(stay.status),
      status_note: orNull(stay.statusNote),
    })),
    booking_items: [],
    car_rentals: document.carRentals.map((rental, index) => ({
      company: rental.company,
      drop_off_date: rental.dropOff.date,
      drop_off_location: orNull(rental.dropOff.location),
      drop_off_place_id: orNull(rental.dropOff.placeId),
      drop_off_time: orNull(rental.dropOff.time),
      id: rental.id,
      links: rental.links as NonNullable<Json>,
      notes: orNull(rental.notes),
      pick_up_date: rental.pickUp.date,
      pick_up_location: orNull(rental.pickUp.location),
      pick_up_place_id: orNull(rental.pickUp.placeId),
      pick_up_time: orNull(rental.pickUp.time),
      reservation_url: orNull(rental.reservationUrl),
      sort_order: index,
      status: orNull(rental.status),
      vehicle: orNull(rental.vehicle),
    })),
    driving_plans: document.drivingPlans.map((plan, index) => ({
      destination_place_id: orNull(plan.destination?.placeId),
      destination_text: orNull(plan.destination?.text),
      distance: orNull(plan.distance),
      estimated_travel: orNull(plan.estimatedTravel),
      id: plan.id,
      links: plan.links as NonNullable<Json>,
      notes: orNull(plan.notes),
      origin_place_id: orNull(plan.origin?.placeId),
      origin_text: orNull(plan.origin?.text),
      route_polyline: orNull(plan.routePolyline),
      sort_order: index,
      title: plan.title,
    })),
    driving_stops: document.drivingPlans.flatMap((plan) => plan.stops.map((stop, index) => ({
      id: stop.id,
      is_optional: stop.optional,
      label: stop.label,
      parking_tip: orNull(stop.parkingTip),
      place_id: orNull(stop.placeId),
      plan_id: plan.id,
      sort_order: index,
    }))),
    item_places: [],
    items: [],
    notes: document.planningNotes.map((note, index) => noteRow(note, null, index)),
    places: document.places.map((place, index) => ({
      address: orNull(place.address),
      coordinate_source: orNull(place.coordinateSource),
      google_place_id: orNull(place.googlePlaceId),
      id: place.id,
      kind: place.kind,
      lat: place.coordinates?.lat ?? null,
      links: place.links as NonNullable<Json>,
      lng: place.coordinates?.lng ?? null,
      locality: orNull(place.locality),
      maps_url: orNull(place.mapsUrl),
      meal_types: place.mealTypes,
      name: place.name,
      notes: orNull(place.notes),
      sort_order: index,
    })),
    private_details: document.sensitive.map(privateDetailRow),
    resources: document.resources.map((resource, index) => ({
      description: orNull(resource.description),
      id: resource.id,
      kind: resource.kind,
      sort_order: index,
      title: resource.title,
      url: resource.url,
      visibility: resource.visibility,
    })),
    section_weather_places: [],
    sections: [],
    todo_categories: document.todoCategories.map((category, index) => ({
      id: category.id,
      is_urgent: category.urgent,
      sort_order: index,
      subtitle: orNull(category.subtitle),
      title: category.title,
    })),
    todos: document.todos.map((todo, index) => ({
      category_id: orNull(todo.categoryId),
      completed_at: todo.status === "done" ? orNull(todo.completedAt) : null,
      completed_by: null,
      details: orNull(todo.details),
      due_date: orNull(todo.dueDate),
      id: todo.id,
      section_id: orNull(todo.sectionId),
      sort_order: index,
      status: todo.status,
      title: todo.title,
      visibility: todo.visibility,
    })),
    trip: {
      countries: document.countries,
      end_date: orNull(exact?.endDate),
      id: document.id,
      rents_car: document.rentsCar,
      slug: document.slug,
      start_date: orNull(exact?.startDate),
      status: document.status,
      summary: orNull(document.summary),
      time_zone: document.timeZone,
      title: document.title,
      window_month: orNull(month?.month),
      window_year: orNull(month?.year),
    },
  };

  document.sections.forEach((section, sectionIndex) => {
    snapshot.sections.push({
      accommodation_id: orNull(section.accommodationId),
      booking_note: orNull(section.bookingNote),
      date: orNull(section.date),
      details: section.details as NonNullable<Json>,
      driving_plan_id: orNull(section.drivingPlanId),
      id: section.id,
      overnight_kind: orNull(section.overnight?.kind),
      overnight_label: orNull(section.overnight?.label),
      pace: orNull(section.pace),
      parking_place_id: orNull(section.parkingPlaceId),
      rhythm_note: orNull(section.rhythmNote),
      sort_order: sectionIndex,
      start_text: orNull(section.start),
      summary: orNull(section.summary),
      theme_tag: orNull(section.themeTag),
      time_zone: orNull(section.timeZone),
      title: section.title,
      travel_text: orNull(section.travel),
    });

    section.weatherPlaceIds.forEach((placeId, placeIndex) => {
      snapshot.section_weather_places.push({ place_id: placeId, section_id: section.id, sort_order: placeIndex });
    });

    section.items.forEach((item, itemIndex) => {
      snapshot.items.push({
        accommodation_id: orNull(item.accommodationId),
        description: orNull(item.description),
        driving_plan_id: orNull(item.drivingPlanId),
        end_date: orNull(item.end?.date),
        end_time: orNull(item.end?.time),
        end_time_zone: orNull(item.end?.timeZone),
        google_place_id: orNull(item.googlePlaceId),
        id: item.id,
        links: item.links as NonNullable<Json>,
        location: orNull(item.location),
        priority: orNull(item.priority),
        section_id: section.id,
        sort_order: itemIndex,
        start_date: orNull(item.start?.date),
        start_time: orNull(item.start?.time),
        start_time_zone: orNull(item.start?.timeZone),
        state: item.state,
        time_label: orNull(item.timeLabel),
        title: item.title,
        type: item.type,
      });

      item.placeIds.forEach((placeId, placeIndex) => {
        snapshot.item_places.push({ item_id: item.id, place_id: placeId, sort_order: placeIndex });
      });
    });

    section.bookings.forEach((booking, bookingIndex) => {
      snapshot.booking_items.push({
        detail: orNull(booking.detail),
        id: booking.id,
        link: orNull(booking.link),
        name: booking.name,
        section_id: section.id,
        sort_order: bookingIndex,
        status: booking.status,
      });
    });

    section.notes.forEach((note, noteIndex) => snapshot.notes.push(noteRow(note, section.id, noteIndex)));
  });

  return snapshot;
}

// ---------------------------------------------------------------------------
// Snapshot → document
// ---------------------------------------------------------------------------

function noteFromRow(row: SnapshotRow<"trip_notes">): TripNote {
  return defined({
    id: row.id,
    itemId: optional(row.item_id),
    kind: row.kind,
    text: row.text,
    visibility: row.visibility,
  });
}

function sensitiveFromRow(row: SnapshotRow<"trip_private_details">): TripSensitive {
  const entry = (Object.entries(SENSITIVE_TARGET_COLUMNS) as [keyof typeof SENSITIVE_TARGET_COLUMNS, string][])
    .find(([, column]) => row[column as keyof typeof row]);

  return defined({
    category: row.category,
    fields: row.fields,
    id: row.id,
    target: entry ? { id: row[entry[1] as keyof typeof row] as string, type: entry[0] } : undefined,
  }) as TripSensitive;
}

export function snapshotToDocument(snapshot: TripSnapshot): TripDocument {
  const { trip } = snapshot;
  const itemsBySection = groupBy(bySortOrder(snapshot.items), (row) => row.section_id);
  const placesByItem = groupBy(bySortOrder(snapshot.item_places), (row) => row.item_id);
  const weatherPlacesBySection = groupBy(bySortOrder(snapshot.section_weather_places), (row) => row.section_id);
  const bookingsBySection = groupBy(bySortOrder(snapshot.booking_items), (row) => row.section_id);
  const notesBySection = groupBy(bySortOrder(snapshot.notes), (row) => row.section_id);
  const stopsByPlan = groupBy(bySortOrder(snapshot.driving_stops), (row) => row.plan_id);

  let travelWindow: TripDocument["travelWindow"];

  if (trip.start_date && trip.end_date) {
    travelWindow = { endDate: trip.end_date, startDate: trip.start_date };
  } else if (trip.window_month) {
    travelWindow = defined({ month: trip.window_month, year: optional(trip.window_year) });
  }

  return defined({
    // Older rows (and the Highlights read before v2) may lack the column.
    countries: (trip.countries ?? []) as TripDocument["countries"],
    // Likewise rows and Highlights reads from before v4.
    rentsCar: trip.rents_car ?? false,
    carRentals: bySortOrder(snapshot.car_rentals).map((row) => defined({
      company: row.company,
      dropOff: rentalEndFromRow(row.drop_off_date, row.drop_off_time, row.drop_off_location, row.drop_off_place_id),
      id: row.id,
      links: row.links as TripDocument["carRentals"][number]["links"],
      notes: optional(row.notes),
      pickUp: rentalEndFromRow(row.pick_up_date, row.pick_up_time, row.pick_up_location, row.pick_up_place_id),
      reservationUrl: optional(row.reservation_url),
      status: optional(row.status),
      vehicle: optional(row.vehicle),
    })),
    accommodations: bySortOrder(snapshot.accommodations).map((row) => defined({
      address: optional(row.address),
      area: optional(row.area),
      breakfast: optional(row.breakfast),
      checkIn: optional(row.check_in_date),
      checkInWindow: optional(row.check_in_window),
      checkOut: optional(row.check_out_date),
      checkOutWindow: optional(row.check_out_window),
      facilities: optional(row.facilities),
      freeCancellationUntil: optional(row.free_cancellation_until),
      id: row.id,
      kitchen: optional(row.kitchen),
      links: row.links as TripDocument["accommodations"][number]["links"],
      name: row.name,
      note: optional(row.note),
      parking: optional(row.parking),
      placeId: optional(row.place_id),
      reservationUrl: optional(row.reservation_url),
      status: optional(row.status),
      statusNote: optional(row.status_note),
    })),
    drivingPlans: bySortOrder(snapshot.driving_plans).map((row) => defined({
      destination: row.destination_text || row.destination_place_id
        ? defined({ placeId: optional(row.destination_place_id), text: optional(row.destination_text) })
        : undefined,
      distance: optional(row.distance),
      estimatedTravel: optional(row.estimated_travel),
      id: row.id,
      links: row.links as TripDocument["drivingPlans"][number]["links"],
      notes: optional(row.notes),
      origin: row.origin_text || row.origin_place_id
        ? defined({ placeId: optional(row.origin_place_id), text: optional(row.origin_text) })
        : undefined,
      routePolyline: optional(row.route_polyline),
      stops: (stopsByPlan.get(row.id) ?? []).map((stop) => defined({
        id: stop.id,
        label: stop.label,
        optional: stop.is_optional,
        parkingTip: optional(stop.parking_tip),
        placeId: optional(stop.place_id),
      })),
      title: row.title,
    })),
    id: trip.id,
    places: bySortOrder(snapshot.places).map((row) => defined({
      address: optional(row.address),
      coordinateSource: optional(row.coordinate_source),
      coordinates: row.lat !== null && row.lng !== null ? { lat: row.lat, lng: row.lng } : undefined,
      googlePlaceId: optional(row.google_place_id),
      id: row.id,
      kind: row.kind,
      links: row.links as TripDocument["places"][number]["links"],
      locality: optional(row.locality),
      mapsUrl: optional(row.maps_url),
      mealTypes: row.meal_types,
      name: row.name,
      notes: optional(row.notes),
    })),
    planningNotes: (notesBySection.get(null) ?? []).map(noteFromRow),
    resources: bySortOrder(snapshot.resources).map((row) => defined({
      description: optional(row.description),
      id: row.id,
      kind: row.kind,
      title: row.title,
      url: row.url,
      visibility: row.visibility,
    })),
    schemaVersion: TRIP_SCHEMA_VERSION,
    sections: bySortOrder(snapshot.sections).map((row) => defined({
      accommodationId: optional(row.accommodation_id),
      bookingNote: optional(row.booking_note),
      bookings: (bookingsBySection.get(row.id) ?? []).map((booking) => defined({
        detail: optional(booking.detail),
        id: booking.id,
        link: optional(booking.link),
        name: booking.name,
        status: booking.status,
      })),
      date: optional(row.date),
      details: row.details as DayDetails,
      drivingPlanId: optional(row.driving_plan_id),
      id: row.id,
      items: (itemsBySection.get(row.id) ?? []).map((item) => defined({
        accommodationId: optional(item.accommodation_id),
        description: optional(item.description),
        drivingPlanId: optional(item.driving_plan_id),
        end: toLocalDateTime(item.end_date, item.end_time, item.end_time_zone),
        googlePlaceId: optional(item.google_place_id),
        id: item.id,
        links: item.links as TripDocument["sections"][number]["items"][number]["links"],
        location: optional(item.location),
        placeIds: (placesByItem.get(item.id) ?? []).map((link) => link.place_id),
        priority: optional(item.priority),
        start: toLocalDateTime(item.start_date, item.start_time, item.start_time_zone),
        state: item.state,
        timeLabel: optional(item.time_label),
        title: item.title,
        type: item.type,
      })),
      notes: (notesBySection.get(row.id) ?? []).map(noteFromRow),
      overnight: row.overnight_kind
        ? defined({ kind: row.overnight_kind, label: optional(row.overnight_label) })
        : undefined,
      pace: optional(row.pace),
      parkingPlaceId: optional(row.parking_place_id),
      rhythmNote: optional(row.rhythm_note),
      start: optional(row.start_text),
      summary: optional(row.summary),
      themeTag: optional(row.theme_tag),
      timeZone: optional(row.time_zone),
      title: row.title,
      travel: optional(row.travel_text),
      weatherPlaceIds: (weatherPlacesBySection.get(row.id) ?? []).map((link) => link.place_id),
    })),
    sensitive: bySortOrder(snapshot.private_details).map(sensitiveFromRow),
    slug: trip.slug,
    status: trip.status,
    summary: optional(trip.summary),
    timeZone: trip.time_zone,
    title: trip.title,
    todoCategories: bySortOrder(snapshot.todo_categories).map((row) => defined({
      id: row.id,
      subtitle: optional(row.subtitle),
      title: row.title,
      urgent: row.is_urgent,
    })),
    todos: bySortOrder(snapshot.todos).map((row) => defined({
      categoryId: optional(row.category_id),
      completedAt: optional(row.completed_at),
      details: optional(row.details),
      dueDate: optional(row.due_date),
      id: row.id,
      sectionId: optional(row.section_id),
      status: row.status,
      title: row.title,
      visibility: row.visibility,
    })),
    travelWindow,
  });
}

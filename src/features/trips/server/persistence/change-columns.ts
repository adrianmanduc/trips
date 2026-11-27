import "server-only";

import type {
  ItemPlaceRow,
  SectionWeatherPlaceRow,
  TripChangeOperation,
  TripChangeTable,
  TripRecordTable,
} from "./trip-snapshot";
import type {
  PrivateDetailFields,
  PrivateDetailTarget,
  TRIP_CHANGE_ENTITIES,
  TRIP_FIELDS,
  TripChange,
  TripChangeEntity,
} from "../../schema/trip-changes";

/**
 * Where each change-set field is stored. Typed against the client contract,
 * so a field added to `schema/trip-changes.ts` without a column (or a column
 * left behind after a field is removed) fails the type check. The resulting
 * column lists must equal the database's `trip_mutable_columns` (checked by
 * an integration test).
 */
type ColumnMap<F> = { [K in keyof F]-?: string };

type EntityColumns = {
  [E in TripChangeEntity]: {
    table: TripRecordTable,
    columns: ColumnMap<(typeof TRIP_CHANGE_ENTITIES)[E]["fields"]>
  }
};

export const ENTITY_COLUMNS = {
  place: {
    columns: {
      address: "address",
      coordinateSource: "coordinate_source",
      googlePlaceId: "google_place_id",
      kind: "kind",
      lat: "lat",
      links: "links",
      lng: "lng",
      locality: "locality",
      mapsUrl: "maps_url",
      mealTypes: "meal_types",
      name: "name",
      notes: "notes",
      sortOrder: "sort_order",
    },
    table: "trip_places",
  },
  accommodation: {
    columns: {
      address: "address",
      area: "area",
      breakfast: "breakfast",
      checkIn: "check_in_date",
      checkInWindow: "check_in_window",
      checkOut: "check_out_date",
      checkOutWindow: "check_out_window",
      facilities: "facilities",
      freeCancellationUntil: "free_cancellation_until",
      kitchen: "kitchen",
      links: "links",
      name: "name",
      note: "note",
      parking: "parking",
      placeId: "place_id",
      reservationUrl: "reservation_url",
      sortOrder: "sort_order",
      status: "status",
      statusNote: "status_note",
    },
    table: "trip_accommodations",
  },
  drivingPlan: {
    columns: {
      destinationPlaceId: "destination_place_id",
      destinationText: "destination_text",
      distance: "distance",
      estimatedTravel: "estimated_travel",
      links: "links",
      notes: "notes",
      originPlaceId: "origin_place_id",
      originText: "origin_text",
      routePolyline: "route_polyline",
      sortOrder: "sort_order",
      title: "title",
    },
    table: "trip_driving_plans",
  },
  drivingStop: {
    columns: {
      label: "label",
      optional: "is_optional",
      parkingTip: "parking_tip",
      placeId: "place_id",
      planId: "plan_id",
      sortOrder: "sort_order",
    },
    table: "trip_driving_stops",
  },
  carRental: {
    columns: {
      company: "company",
      dropOffDate: "drop_off_date",
      dropOffLocation: "drop_off_location",
      dropOffPlaceId: "drop_off_place_id",
      dropOffTime: "drop_off_time",
      links: "links",
      notes: "notes",
      pickUpDate: "pick_up_date",
      pickUpLocation: "pick_up_location",
      pickUpPlaceId: "pick_up_place_id",
      pickUpTime: "pick_up_time",
      reservationUrl: "reservation_url",
      sortOrder: "sort_order",
      status: "status",
      vehicle: "vehicle",
    },
    table: "trip_car_rentals",
  },
  section: {
    columns: {
      accommodationId: "accommodation_id",
      bookingNote: "booking_note",
      date: "date",
      details: "details",
      drivingPlanId: "driving_plan_id",
      overnightKind: "overnight_kind",
      overnightLabel: "overnight_label",
      pace: "pace",
      parkingPlaceId: "parking_place_id",
      rhythmNote: "rhythm_note",
      sortOrder: "sort_order",
      start: "start_text",
      summary: "summary",
      themeTag: "theme_tag",
      timeZone: "time_zone",
      title: "title",
      travel: "travel_text",
    },
    table: "trip_sections",
  },
  item: {
    columns: {
      accommodationId: "accommodation_id",
      description: "description",
      drivingPlanId: "driving_plan_id",
      endDate: "end_date",
      endTime: "end_time",
      endTimeZone: "end_time_zone",
      googlePlaceId: "google_place_id",
      links: "links",
      location: "location",
      priority: "priority",
      sectionId: "section_id",
      sortOrder: "sort_order",
      startDate: "start_date",
      startTime: "start_time",
      startTimeZone: "start_time_zone",
      state: "state",
      timeLabel: "time_label",
      title: "title",
      type: "type",
    },
    table: "itinerary_items",
  },
  bookingItem: {
    columns: {
      detail: "detail",
      link: "link",
      name: "name",
      sectionId: "section_id",
      sortOrder: "sort_order",
      status: "status",
    },
    table: "trip_booking_items",
  },
  todoCategory: {
    columns: {
      sortOrder: "sort_order",
      subtitle: "subtitle",
      title: "title",
      urgent: "is_urgent",
    },
    table: "trip_todo_categories",
  },
  todo: {
    columns: {
      categoryId: "category_id",
      details: "details",
      dueDate: "due_date",
      sectionId: "section_id",
      sortOrder: "sort_order",
      title: "title",
      visibility: "visibility",
    },
    table: "trip_todos",
  },
  note: {
    columns: {
      itemId: "item_id",
      kind: "kind",
      sectionId: "section_id",
      sortOrder: "sort_order",
      text: "text",
      visibility: "visibility",
    },
    table: "trip_notes",
  },
  resource: {
    columns: {
      description: "description",
      kind: "kind",
      sortOrder: "sort_order",
      title: "title",
      url: "url",
      visibility: "visibility",
    },
    table: "trip_resources",
  },
} as const satisfies EntityColumns;

export const TRIP_COLUMNS = {
  countries: "countries",
  rentsCar: "rents_car",
  slug: "slug",
  status: "status",
  summary: "summary",
  timeZone: "time_zone",
  title: "title",
} as const satisfies ColumnMap<typeof TRIP_FIELDS>;

export const PRIVATE_DETAIL_TARGET_COLUMNS = {
  accommodationId: "accommodation_id",
  bookingItemId: "booking_item_id",
  carRentalId: "car_rental_id",
  drivingPlanId: "driving_plan_id",
  itemId: "item_id",
  placeId: "place_id",
  sectionId: "section_id",
} as const satisfies Record<PrivateDetailTarget, string>;

/**
 * Trip columns the server writes only through the date-range flow, never
 * from an editor change set.
 */
export const DATE_RANGE_TRIP_COLUMNS = ["start_date", "end_date", "window_month", "window_year"] as const;

/**
 * Every column the server writes through `trip_apply_changes`, per table:
 * the change-set fields plus the date-range columns. Must equal the
 * database's `trip_mutable_columns` (integration test).
 */
export function changeSetColumns(): Record<TripChangeTable, string[]> {
  const columns = Object.fromEntries(
    Object.values(ENTITY_COLUMNS).map((spec) => [spec.table, Object.values(spec.columns)]),
  ) as Record<TripChangeTable, string[]>;

  columns.trips = [...Object.values(TRIP_COLUMNS), ...DATE_RANGE_TRIP_COLUMNS];
  columns.itinerary_item_places = ["item_id", "place_id", "sort_order"];
  columns.trip_section_weather_places = ["section_id", "place_id", "sort_order"];
  columns.trip_private_details = ["category", "fields", ...Object.values(PRIVATE_DETAIL_TARGET_COLUMNS), "sort_order"];

  return columns;
}

function toColumns(fields: Record<string, unknown>, columns: Record<string, string>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([name, value]) => [columns[name], value]));
}

/** A private detail row; every target column is sent so moving a detail clears its old target. */
function privateDetailRow(fields: PrivateDetailFields): Record<string, unknown> {
  const row: Record<string, unknown> = { category: fields.category, fields: fields.fields, sort_order: fields.sortOrder };

  for (const [name, column] of Object.entries(PRIVATE_DETAIL_TARGET_COLUMNS)) {
    row[column] = fields[name as PrivateDetailTarget] ?? null;
  }

  return row;
}

/** Translates validated changes into `trip_apply_changes` operations. */
export function toDatabaseOperations(changes: readonly TripChange[]): TripChangeOperation[] {
  return changes.map((change): TripChangeOperation => {
    if (change.entity === "trip") {
      return { op: "update", row: toColumns(change.fields, TRIP_COLUMNS), table: "trips" };
    }

    if (change.entity === "itemPlace") {
      const row: ItemPlaceRow = { item_id: change.itemId, place_id: change.placeId };

      return change.op === "link"
        ? { op: "insert", row: { ...row, sort_order: change.sortOrder ?? 0 }, table: "itinerary_item_places" }
        : { op: "delete", row, table: "itinerary_item_places" };
    }

    if (change.entity === "sectionWeatherPlace") {
      const row: SectionWeatherPlaceRow = { place_id: change.placeId, section_id: change.sectionId };

      return change.op === "link"
        ? { op: "insert", row: { ...row, sort_order: change.sortOrder ?? 0 }, table: "trip_section_weather_places" }
        : { op: "delete", row, table: "trip_section_weather_places" };
    }

    const table: TripRecordTable = change.entity === "privateDetail"
      ? "trip_private_details"
      : ENTITY_COLUMNS[change.entity].table;

    if (change.op === "delete") {
      return { expectedVersion: change.expectedVersion, id: change.id, op: "delete", table };
    }

    const row = change.entity === "privateDetail"
      ? privateDetailRow(change.fields)
      : toColumns(change.fields, ENTITY_COLUMNS[change.entity].columns);

    return change.op === "create"
      ? { op: "insert", row: { ...row, id: change.id }, table }
      : {
        expectedVersion: change.expectedVersion, id: change.id, op: "update", row, table
      };
  });
}

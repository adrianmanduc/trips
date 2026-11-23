import "server-only";

import { TripError } from "../errors";

import type { TripSnapshot } from "./trip-snapshot";

/**
 * Row-level database constraints a Trip JSON document cannot express (it
 * orders by array position), checked before writing so the server refuses a
 * change with the same error the database would give, instead of failing
 * mid-transaction. Names match the constraints in the schema migration.
 * Document-level rules live in `domain/validate-trip-document.ts`.
 */

/** `unique (<parent>, sort_order)` constraints, per snapshot key. */
const UNIQUE_ORDERS = [
  { constraint: "trip_driving_stops_order", key: "driving_stops", parent: "plan_id" },
  { constraint: "trip_sections_order", key: "sections", parent: null },
  { constraint: "itinerary_items_order", key: "items", parent: "section_id" },
  { constraint: "trip_booking_items_order", key: "booking_items", parent: "section_id" },
  { constraint: "trip_todo_categories_order", key: "todo_categories", parent: null },
  { constraint: "trip_resources_order", key: "resources", parent: null },
] as const;

/** `pg_column_size` limits on JSON columns; the UTF-8 JSON length is a close, slightly larger estimate. */
const MAX_DETAILS_BYTES = 65_536;
const MAX_PRIVATE_FIELDS_BYTES = 16_384;

const jsonBytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;

type Row = Record<string, unknown>;

/** Throws the TripError the database would raise for the first violated constraint. */
export function assertSnapshotConstraints(snapshot: TripSnapshot): void {
  for (const { constraint, key, parent } of UNIQUE_ORDERS) {
    const seen = new Set<string>();

    for (const row of snapshot[key] as Row[]) {
      const slot = `${parent ? String(row[parent]) : ""}:${String(row.sort_order)}`;

      if (seen.has(slot)) {
        throw TripError.invalid("duplicate", constraint);
      }

      seen.add(slot);
    }
  }

  for (const place of snapshot.places) {
    if ((place.lat === null) !== (place.lng === null)) {
      throw TripError.invalid("check_failed", "trip_places_coordinates_pair");
    }

    if (place.lat !== null && place.coordinate_source === null) {
      throw TripError.invalid("check_failed", "trip_places_coordinate_source");
    }
  }

  for (const item of snapshot.items) {
    if (item.end_date !== null && item.start_date === null) {
      throw TripError.invalid("check_failed", "itinerary_items_end_needs_start");
    }
  }

  if (snapshot.sections.some((section) => jsonBytes(section.details) > MAX_DETAILS_BYTES)) {
    throw TripError.invalid("check_failed", "trip_sections_details_check");
  }

  if (snapshot.private_details.some((detail) => jsonBytes(detail.fields) > MAX_PRIVATE_FIELDS_BYTES)) {
    throw TripError.invalid("check_failed", "trip_private_details_fields_check");
  }
}

import type { Database, Tables } from "@/types/database";

/**
 * The database snapshot of one trip: the shape `trip_snapshot` returns and
 * `trip_create_from_snapshot` accepts (snake_case rows, `sort_order` for
 * order). Bookkeeping columns (trip id, versions, timestamps) are left out;
 * rows read from the database may carry them and they are ignored.
 */
type TableName = keyof Database["public"]["Tables"];
type Bookkeeping = "trip_id" | "version" | "created_at" | "updated_at";

export type SnapshotRow<T extends TableName> = Omit<Tables<T>, Bookkeeping>;

export type TripSnapshot = {
  trip: Omit<Tables<"trips">, "revision" | "created_by" | "created_at" | "updated_at">,
  places: SnapshotRow<"trip_places">[],
  accommodations: SnapshotRow<"trip_accommodations">[],
  driving_plans: SnapshotRow<"trip_driving_plans">[],
  driving_stops: SnapshotRow<"trip_driving_stops">[],
  sections: SnapshotRow<"trip_sections">[],
  items: SnapshotRow<"itinerary_items">[],
  item_places: Omit<Tables<"itinerary_item_places">, "trip_id" | "created_at">[],
  booking_items: SnapshotRow<"trip_booking_items">[],
  todo_categories: SnapshotRow<"trip_todo_categories">[],
  todos: SnapshotRow<"trip_todos">[],
  notes: SnapshotRow<"trip_notes">[],
  resources: SnapshotRow<"trip_resources">[],
  private_details: SnapshotRow<"trip_private_details">[]
};

/** Tables a change set may touch (see `trip_mutable_columns` in the database). */
export type TripChangeTable =
  | "trips" | "trip_places" | "trip_accommodations" | "trip_driving_plans" | "trip_driving_stops"
  | "trip_sections" | "itinerary_items" | "itinerary_item_places" | "trip_booking_items"
  | "trip_todo_categories" | "trip_todos" | "trip_notes" | "trip_resources" | "trip_private_details";

/** One operation of a change set, as `trip_apply_changes` expects it. */
export type TripChangeOperation =
  | { op: "upsert", table: TripChangeTable, row: Record<string, unknown>, expectedVersion?: number }
  | { op: "delete", table: TripChangeTable, id: string, expectedVersion?: number };

/** Sensitive targets in the document and their private-detail columns. */
export const SENSITIVE_TARGET_COLUMNS = {
  accommodation: "accommodation_id",
  bookingItem: "booking_item_id",
  drivingPlan: "driving_plan_id",
  item: "item_id",
  place: "place_id",
  section: "section_id",
} as const;

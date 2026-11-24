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
  /** The workspace is set by the server from the viewer, never by a snapshot. */
  trip: Omit<Tables<"trips">, "workspace_id" | "revision" | "created_by" | "created_at" | "updated_at">,
  places: SnapshotRow<"trip_places">[],
  accommodations: SnapshotRow<"trip_accommodations">[],
  driving_plans: SnapshotRow<"trip_driving_plans">[],
  driving_stops: SnapshotRow<"trip_driving_stops">[],
  car_rentals: SnapshotRow<"trip_car_rentals">[],
  sections: SnapshotRow<"trip_sections">[],
  items: SnapshotRow<"itinerary_items">[],
  item_places: Omit<Tables<"itinerary_item_places">, "trip_id" | "created_at">[],
  section_weather_places: Omit<Tables<"trip_section_weather_places">, "trip_id" | "created_at">[],
  booking_items: SnapshotRow<"trip_booking_items">[],
  todo_categories: SnapshotRow<"trip_todo_categories">[],
  todos: SnapshotRow<"trip_todos">[],
  notes: SnapshotRow<"trip_notes">[],
  resources: SnapshotRow<"trip_resources">[],
  private_details: SnapshotRow<"trip_private_details">[]
};

/** Trip-owned tables whose rows have their own id and version. */
export type TripRecordTable =
  | "trip_places" | "trip_accommodations" | "trip_driving_plans" | "trip_driving_stops" | "trip_car_rentals"
  | "trip_sections" | "itinerary_items" | "trip_booking_items"
  | "trip_todo_categories" | "trip_todos" | "trip_notes" | "trip_resources" | "trip_private_details";

/** Tables a change set may touch (see `trip_mutable_columns` in the database). */
export type TripChangeTable = TripRecordTable | "trips" | TripLinkTable;

/** Link tables: no id or version of their own, keyed by both ends. */
export type TripLinkTable = "itinerary_item_places" | "trip_section_weather_places";

export type ItemPlaceRow = { item_id: string, place_id: string, sort_order?: number };
export type SectionWeatherPlaceRow = { section_id: string, place_id: string, sort_order?: number };

/**
 * One operation of a change set, as `trip_apply_changes` expects it. Insert
 * fails if the id exists; update and delete fail unless the id belongs to
 * this trip. Nothing is upserted, so a stale edit cannot resurrect a deleted
 * record.
 */
export type TripChangeOperation =
  | { op: "insert", table: TripRecordTable, row: Record<string, unknown> & { id: string } }
  | { op: "update", table: TripRecordTable, id: string, row: Record<string, unknown>, expectedVersion?: number }
  | { op: "delete", table: TripRecordTable, id: string, expectedVersion?: number }
  /** The trip row itself; it is only ever updated. */
  | { op: "update", table: "trips", row: Record<string, unknown> }
  /** Item–place links have no id of their own. */
  | { op: "insert" | "delete", table: "itinerary_item_places", row: ItemPlaceRow }
  /** Day–weather-place links likewise; insert links or re-orders, delete unlinks. */
  | { op: "insert" | "delete", table: "trip_section_weather_places", row: SectionWeatherPlaceRow };

/** Sensitive targets in the document and their private-detail columns. */
export const SENSITIVE_TARGET_COLUMNS = {
  accommodation: "accommodation_id",
  bookingItem: "booking_item_id",
  carRental: "car_rental_id",
  drivingPlan: "driving_plan_id",
  item: "item_id",
  place: "place_id",
  section: "section_id",
} as const;

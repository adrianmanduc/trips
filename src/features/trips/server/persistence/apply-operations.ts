import "server-only";

import { TripError } from "../errors";

import { changeSetColumns } from "./change-columns";

import type { TripChangeOperation, TripLinkTable, TripRecordTable, TripSnapshot } from "./trip-snapshot";

/**
 * Applies change-set operations to a snapshot in memory, the way
 * `trip_apply_changes` applies them in the database: same insert, update and
 * delete rules, same column defaults, same foreign-key cascades and
 * set-nulls, and an item's notes follow it to another day.
 *
 * The result is validated as a whole Trip JSON document before anything is
 * written, so the editor and MCP can never store a trip that would not
 * import. MCP previews (M2) reuse it to show the outcome without writing.
 * The database stays authoritative: it repeats every check that matters for
 * integrity.
 */

type Row = Record<string, unknown> & { id: string };
type LinkKey = "item_places" | "section_weather_places";
type RecordKey = Exclude<keyof TripSnapshot, "trip" | LinkKey>;
type LinkRow = { place_id: string, sort_order?: number } & Record<string, unknown>;

const SNAPSHOT_KEY = {
  itinerary_items: "items",
  trip_accommodations: "accommodations",
  trip_booking_items: "booking_items",
  trip_car_rentals: "car_rentals",
  trip_driving_plans: "driving_plans",
  trip_driving_stops: "driving_stops",
  trip_notes: "notes",
  trip_places: "places",
  trip_private_details: "private_details",
  trip_resources: "resources",
  trip_sections: "sections",
  trip_todo_categories: "todo_categories",
  trip_todos: "todos",
} as const satisfies Record<TripRecordTable, RecordKey>;

/** Link tables: a record (the owner) linked to places, ordered by sort_order. */
const LINKS = {
  itinerary_item_places: { key: "item_places", owner: "item_id", ownerTable: "itinerary_items" },
  trip_section_weather_places: { key: "section_weather_places", owner: "section_id", ownerTable: "trip_sections" },
} as const satisfies Record<TripLinkTable, { key: LinkKey, owner: string, ownerTable: TripRecordTable }>;

/** Column defaults from the schema migration, for columns an insert may omit. */
const INSERT_DEFAULTS: Record<TripRecordTable, Record<string, unknown>> = {
  itinerary_items: { links: [], state: "tentative" },
  trip_accommodations: { links: [], sort_order: 0 },
  trip_booking_items: { status: "pending" },
  trip_car_rentals: { links: [], sort_order: 0 },
  trip_driving_plans: { links: [], sort_order: 0 },
  trip_driving_stops: { is_optional: false },
  trip_notes: { kind: "note", visibility: "private" },
  trip_places: { kind: "other", links: [], meal_types: [], sort_order: 0 },
  trip_private_details: { sort_order: 0 },
  trip_resources: { kind: "link", visibility: "private" },
  trip_sections: { details: {} },
  trip_todo_categories: { is_urgent: false },
  trip_todos: { completed_at: null, completed_by: null, status: "open", visibility: "private" },
};

type ForeignKey = { child: RecordKey | LinkKey, column: string, onDelete: "cascade" | "set null" };

/** The same-trip foreign keys of the schema migration, by referenced table. */
const REFERENCED_BY: Partial<Record<RecordKey, ForeignKey[]>> = {
  accommodations: [
    { child: "sections", column: "accommodation_id", onDelete: "set null" },
    { child: "items", column: "accommodation_id", onDelete: "set null" },
    { child: "private_details", column: "accommodation_id", onDelete: "cascade" },
  ],
  booking_items: [
    { child: "private_details", column: "booking_item_id", onDelete: "cascade" },
  ],
  car_rentals: [
    { child: "private_details", column: "car_rental_id", onDelete: "cascade" },
  ],
  driving_plans: [
    { child: "driving_stops", column: "plan_id", onDelete: "cascade" },
    { child: "sections", column: "driving_plan_id", onDelete: "set null" },
    { child: "items", column: "driving_plan_id", onDelete: "set null" },
    { child: "private_details", column: "driving_plan_id", onDelete: "cascade" },
  ],
  items: [
    { child: "item_places", column: "item_id", onDelete: "cascade" },
    { child: "notes", column: "item_id", onDelete: "cascade" },
    { child: "private_details", column: "item_id", onDelete: "cascade" },
  ],
  places: [
    { child: "accommodations", column: "place_id", onDelete: "set null" },
    { child: "driving_plans", column: "origin_place_id", onDelete: "set null" },
    { child: "driving_plans", column: "destination_place_id", onDelete: "set null" },
    { child: "driving_stops", column: "place_id", onDelete: "set null" },
    { child: "car_rentals", column: "pick_up_place_id", onDelete: "set null" },
    { child: "car_rentals", column: "drop_off_place_id", onDelete: "set null" },
    { child: "sections", column: "parking_place_id", onDelete: "set null" },
    { child: "item_places", column: "place_id", onDelete: "cascade" },
    { child: "section_weather_places", column: "place_id", onDelete: "cascade" },
    { child: "private_details", column: "place_id", onDelete: "cascade" },
  ],
  sections: [
    { child: "items", column: "section_id", onDelete: "cascade" },
    { child: "booking_items", column: "section_id", onDelete: "cascade" },
    { child: "section_weather_places", column: "section_id", onDelete: "cascade" },
    { child: "todos", column: "section_id", onDelete: "set null" },
    { child: "notes", column: "section_id", onDelete: "cascade" },
    { child: "private_details", column: "section_id", onDelete: "cascade" },
  ],
  todo_categories: [
    { child: "todos", column: "category_id", onDelete: "set null" },
  ],
};

class WorkingSnapshot {
  readonly data: TripSnapshot;
  readonly versions: Map<string, number>;
  private readonly columns = changeSetColumns();

  constructor(snapshot: TripSnapshot, versions: Record<string, number>) {
    // structuredClone keeps the caller's snapshot untouched.
    this.data = structuredClone(snapshot);
    this.versions = new Map(Object.entries(versions));
  }

  rows(key: RecordKey): Row[] {
    return this.data[key] as unknown as Row[];
  }

  find(table: TripRecordTable, id: string): Row | undefined {
    return this.rows(SNAPSHOT_KEY[table]).find((row) => row.id === id);
  }

  insert(table: TripRecordTable, row: Row) {
    if (this.find(table, row.id)) {
      throw TripError.duplicateId(`${table}.id`);
    }

    const blank = Object.fromEntries(this.columns[table].map((column) => [column, null]));

    this.rows(SNAPSHOT_KEY[table]).push({ ...blank, ...INSERT_DEFAULTS[table], ...row });
    this.versions.set(row.id, 1);
  }

  update(table: TripRecordTable, id: string, values: Record<string, unknown>, expectedVersion?: number) {
    const row = this.existing(table, id, expectedVersion);

    Object.assign(row, values, { id });
    this.versions.set(id, (this.versions.get(id) ?? 1) + 1);

    if (table === "itinerary_items" && "section_id" in values) {
      for (const note of this.rows("notes")) {
        if (note.item_id === id) {
          note.section_id = values.section_id;
        }
      }
    }
  }

  delete(table: TripRecordTable, id: string, expectedVersion?: number) {
    this.existing(table, id, expectedVersion);
    this.remove(SNAPSHOT_KEY[table], (row) => row.id === id);
  }

  private existing(table: TripRecordTable, id: string, expectedVersion?: number): Row {
    const row = this.find(table, id);

    if (!row) {
      throw TripError.notFound();
    }

    if (expectedVersion !== undefined && expectedVersion !== this.versions.get(id)) {
      throw TripError.staleVersion(table);
    }

    return row;
  }

  /** Deletes matching rows and applies the foreign keys that point at them. */
  private remove(key: RecordKey | LinkKey, matches: (row: Record<string, unknown>) => boolean) {
    const all = this.data[key] as unknown as Record<string, unknown>[];
    const removed = all.filter(matches);

    if (removed.length === 0) {
      return;
    }

    (this.data as Record<typeof key, unknown>)[key] = all.filter((row) => !matches(row));

    if (key === "item_places" || key === "section_weather_places") {
      return;
    }

    const ids = new Set(removed.map((row) => row.id));

    for (const foreignKey of REFERENCED_BY[key] ?? []) {
      if (foreignKey.onDelete === "cascade") {
        this.remove(foreignKey.child, (row) => ids.has(row[foreignKey.column]));
      } else {
        for (const row of this.data[foreignKey.child] as unknown as Record<string, unknown>[]) {
          if (ids.has(row[foreignKey.column])) {
            row[foreignKey.column] = null;
          }
        }
      }
    }
  }

  private links(table: TripLinkTable): Record<string, unknown>[] {
    return this.data[LINKS[table].key] as unknown as Record<string, unknown>[];
  }

  /** Links a place, or re-orders an existing link (the database upserts the sort order). */
  link(table: TripLinkTable, row: LinkRow) {
    const { owner, ownerTable } = LINKS[table];
    const existing = this.links(table).find((link) => link[owner] === row[owner] && link.place_id === row.place_id);

    if (existing) {
      existing.sort_order = row.sort_order ?? 0;
      return;
    }

    if (!this.find(ownerTable, String(row[owner])) || !this.find("trip_places", row.place_id)) {
      throw TripError.invalid("invalid_reference", table);
    }

    this.links(table).push({ [owner]: row[owner], place_id: row.place_id, sort_order: row.sort_order ?? 0 });
  }

  unlink(table: TripLinkTable, row: LinkRow) {
    const { key, owner } = LINKS[table];
    const before = this.links(table).length;

    this.remove(key, (link) => link[owner] === row[owner] && link.place_id === row.place_id);

    if (this.links(table).length === before) {
      throw TripError.notFound();
    }
  }
}

/** The snapshot after `operations`, or a TripError for the first operation the database would refuse. */
export function applyOperations(
  snapshot: TripSnapshot,
  operations: readonly TripChangeOperation[],
  versions: Record<string, number> = {},
): TripSnapshot {
  const working = new WorkingSnapshot(snapshot, versions);

  for (const operation of operations) {
    if (operation.table === "trips") {
      Object.assign(working.data.trip, operation.row);
    } else if (operation.table === "itinerary_item_places" || operation.table === "trip_section_weather_places") {
      if (operation.op === "insert") {
        working.link(operation.table, operation.row);
      } else {
        working.unlink(operation.table, operation.row);
      }
    } else if (operation.op === "insert") {
      working.insert(operation.table, operation.row);
    } else if (operation.op === "update") {
      working.update(operation.table, operation.id, operation.row, operation.expectedVersion);
    } else {
      working.delete(operation.table, operation.id, operation.expectedVersion);
    }
  }

  return working.data;
}

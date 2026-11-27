import "server-only";

import { Logger } from "@/lib/logger";

import { TripError } from "./errors";

import type { TripChangeOperation, TripSnapshot } from "./persistence/trip-snapshot";
import type { TodoStatus, TripDocument } from "../schema/trip-document";
import type { TodoStatusResult, TripListRow, TripSnapshotKind } from "../types";
import type { Database, Json } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

type DatabaseError = { code?: string, message?: string, details?: string | null };

const CONSTRAINT = /constraint "([a-z0-9_]+)"/;
const COLUMN = /column "([a-z0-9_]+)"/;

/**
 * Turns a Postgres error into a TripError. Postgres messages and details can
 * contain submitted values, so only codes and identifiers are kept.
 */
export function mapDatabaseError(error: DatabaseError): Error {
  const message = error.message ?? "";
  const constraint = CONSTRAINT.exec(message)?.[1];

  switch (error.code) {
    case "TR404":
      return TripError.notFound();
    case "TR409":
      return conflictOf(error.details ?? "");
    case "TR422":
      // A full snapshot list is its own case, so the app can say what to do about it.
      if (error.details === "too_many_snapshots") {
        return TripError.invalid("too_many_snapshots");
      }

      // Our functions put only table/column names in `details`.
      return TripError.invalid("invalid_change", error.details ?? undefined);
    case "23503":
      return TripError.invalid("invalid_reference", constraint);
    case "23505":
      return TripError.invalid("duplicate", constraint);
    case "23514":
      return TripError.invalid("check_failed", constraint);
    case "23502":
      return TripError.invalid("missing_field", COLUMN.exec(message)?.[1]);
    case "22007":
    case "22008":
    case "22P02":
      return TripError.invalid("invalid_value");
    default:
      Logger.error("Trip database call failed", { data: { code: error.code } });
      return new Error("Trip database call failed");
  }
}

/**
 * Our functions put a fixed marker in `detail` for each kind of conflict:
 * `expected <n>, current <m>` (trip revision), `<table>` (record version),
 * `<table>.id` (id already used) or `op_key` (operation key reused for
 * another kind of request).
 */
function conflictOf(detail: string): TripError {
  if (detail === "op_key") {
    return TripError.operationKeyReused();
  }

  if (detail.endsWith(".id")) {
    return TripError.duplicateId(detail);
  }

  return detail.startsWith("expected ") ? TripError.stale() : TripError.staleVersion(detail || undefined);
}

/**
 * The generated RPC types mark every argument as required, but these SQL
 * parameters take null on purpose (no actor, no expected revision). The key
 * must still be sent, or Postgres looks for a function without it.
 */
const sqlNull = <T>(value: T | null): T => value as T;

function required<T>(value: T | null): T {
  if (value === null) {
    throw new Error("Trip database call returned no value");
  }

  return value;
}

function unwrap<T>(result: { data: T, error: DatabaseError | null }): T {
  if (result.error) {
    throw mapDatabaseError(result.error);
  }

  return result.data;
}

export type StoredTripSnapshot = TripSnapshot & {
  /** The trip revision the snapshot was read at. */
  revision: number,
  /** Record versions by id, for optimistic single-record edits. */
  versions: Record<string, number>
};

/** A saved version as listed; `createdBy` stays on the server. */
export type StoredTripSnapshotRow = {
  id: string,
  kind: TripSnapshotKind,
  name: string | null,
  createdBy: string | null,
  createdAt: string,
  tripRevision: number
};

const VERSIONED_KEYS = [
  "places", "accommodations", "driving_plans", "driving_stops", "car_rentals", "sections", "items", "booking_items",
  "todo_categories", "todos", "notes", "resources", "private_details",
] as const;

function toStoredSnapshot(value: Json): StoredTripSnapshot {
  const raw = value as unknown as TripSnapshot & { trip: { revision: number } };
  const versions: Record<string, number> = {};

  for (const key of VERSIONED_KEYS) {
    for (const row of raw[key] as unknown as { id: string, version?: number }[]) {
      if (typeof row.version === "number") {
        versions[row.id] = row.version;
      }
    }
  }

  return { ...raw, revision: raw.trip.revision, versions };
}

/** Rows the Highlights snapshot never selects. */
const EMPTY_PRIVATE_PARTS = { private_details: [], resources: [] } satisfies Partial<TripSnapshot>;

/** Upper bound for one trip list read; paging arrives with the trip list UI if a workspace ever nears it. */
export const TRIP_LIST_LIMIT = 200;

/**
 * Server-only access to one workspace's trips through the database
 * functions. Uses the service role, so every call passes the workspace and
 * the functions refuse trips of any other workspace (as "not found").
 * Callers must have authorised the viewer first.
 */
export function createTripsRepository(client: SupabaseClient<Database>, workspaceId: string) {
  return {
    async listTrips(): Promise<TripListRow[]> {
      const rows = unwrap(await client
        .from("trips")
        .select("id, slug, title, status, summary, countries, start_date, end_date, window_month, window_year, time_zone, revision, updated_at")
        .eq("workspace_id", workspaceId)
        .order("start_date", { ascending: true, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .limit(TRIP_LIST_LIMIT));

      return (rows ?? []).map((row) => ({
        countries: row.countries,
        endDate: row.end_date,
        id: row.id,
        revision: row.revision,
        slug: row.slug,
        startDate: row.start_date,
        status: row.status,
        summary: row.summary,
        timeZone: row.time_zone,
        title: row.title,
        updatedAt: row.updated_at,
        windowMonth: row.window_month,
        windowYear: row.window_year,
      }));
    },

    /** The day planned on a given date in each of these trips (of this workspace), if any. */
    async listDaysOn(requests: readonly { tripId: string, date: string }[]): Promise<{ tripId: string, id: string, title: string, date: string }[]> {
      if (requests.length === 0) {
        return [];
      }

      const rows = unwrap(await client
        .from("trip_sections")
        .select("trip_id, id, title, date, trips!inner(workspace_id)")
        .in("trip_id", requests.map((request) => request.tripId))
        .in("date", [...new Set(requests.map((request) => request.date))])
        .eq("trips.workspace_id", workspaceId));

      // At most one day per trip and date (a unique index); drop pairs nobody asked for.
      return (rows ?? [])
        .map((row) => ({ date: row.date as string, id: row.id, title: row.title, tripId: row.trip_id }))
        .filter((row) => requests.some((request) => request.tripId === row.tripId && request.date === row.date));
    },

    async getSnapshot(tripId: string): Promise<StoredTripSnapshot | null> {
      const data = unwrap(await client.rpc("trip_snapshot", { p_trip_id: tripId, p_workspace_id: workspaceId }));

      return data ? toStoredSnapshot(data) : null;
    },

    /** The SQL-filtered read path for Highlights viewers (defence in depth). */
    async getHighlightsSnapshot(tripId: string): Promise<TripSnapshot | null> {
      const data = unwrap(await client.rpc("highlights_trip_snapshot", { p_trip_id: tripId, p_workspace_id: workspaceId }));

      return data ? { ...EMPTY_PRIVATE_PARTS, ...(data as unknown as TripSnapshot) } : null;
    },

    async createFromSnapshot(
      snapshot: TripSnapshot,
      operationKey: string,
      kind: "create" | "import" | "duplicate",
      actorId: string | null,
    ): Promise<string> {
      const tripId = unwrap(await client.rpc("trip_create_from_snapshot", {
        p_actor: sqlNull(actorId),
        p_kind: kind,
        p_op_key: operationKey,
        p_snapshot: snapshot as unknown as Json,
        p_workspace_id: workspaceId,
      }));

      return required(tripId);
    },

    /** Replaces everything the trip holds with the snapshot's records; returns the new revision. */
    async replaceFromSnapshot(
      tripId: string,
      expectedRevision: number,
      snapshot: TripSnapshot,
      actorId: string | null,
    ): Promise<number> {
      const revision = unwrap(await client.rpc("trip_replace_from_snapshot", {
        p_actor: sqlNull(actorId),
        p_expected_revision: expectedRevision,
        p_snapshot: snapshot as unknown as Json,
        p_trip_id: tripId,
        p_workspace_id: workspaceId,
      }));

      return required(revision);
    },

    async applyChanges(
      tripId: string,
      expectedRevision: number | null,
      operations: readonly TripChangeOperation[],
      actorId: string | null,
    ): Promise<number> {
      const revision = unwrap(await client.rpc("trip_apply_changes", {
        p_actor: sqlNull(actorId),
        p_changes: operations as unknown as Json,
        p_expected_revision: sqlNull(expectedRevision),
        p_trip_id: tripId,
        p_workspace_id: workspaceId,
      }));

      return required(revision);
    },

    async setTodoStatus(tripId: string, todoId: string, status: TodoStatus, actorId: string | null): Promise<TodoStatusResult> {
      const data = unwrap(await client.rpc("trip_set_todo_status", {
        p_actor: sqlNull(actorId),
        p_status: status,
        p_todo_id: todoId,
        p_trip_id: tripId,
        p_workspace_id: workspaceId,
      }));

      const result = data as { id: string, status: TodoStatus, completed_at: string | null, version: number };

      return { completedAt: result.completed_at, id: result.id, status: result.status, version: result.version };
    },

    async deleteTrip(tripId: string, expectedRevision: number | null): Promise<void> {
      unwrap(await client.rpc("trip_delete", {
        p_expected_revision: sqlNull(expectedRevision),
        p_trip_id: tripId,
        p_workspace_id: workspaceId,
      }));
    },

    /** The trip's saved versions, newest first, without their documents. */
    async listSnapshots(tripId: string): Promise<StoredTripSnapshotRow[]> {
      const rows = unwrap(await client.rpc("trip_snapshots_list", { p_trip_id: tripId, p_workspace_id: workspaceId }));

      return (rows ?? []).map((row) => ({
        createdAt: row.created_at,
        createdBy: row.created_by,
        id: row.id,
        kind: row.kind as TripSnapshotKind,
        name: row.name,
        tripRevision: row.trip_revision,
      }));
    },

    /** One saved version's Trip JSON document, unparsed (it may be an older schema version). */
    async getSnapshotDocument(tripId: string, snapshotId: string): Promise<unknown> {
      return unwrap(await client.rpc("trip_snapshot_get", {
        p_snapshot_id: snapshotId, p_trip_id: tripId, p_workspace_id: workspaceId,
      }));
    },

    /** Saves a version of the trip, only while the trip is still at `expectedRevision`. */
    async saveSnapshot(tripId: string, input: {
      id: string,
      kind: TripSnapshotKind,
      name: string | null,
      document: TripDocument,
      expectedRevision: number,
      actorId: string | null,
      /** An automatic snapshot pruning must not remove (the one being restored). */
      keepSnapshotId: string | null
    }): Promise<void> {
      unwrap(await client.rpc("trip_snapshot_save", {
        p_actor: sqlNull(input.actorId),
        p_document: input.document as unknown as Json,
        p_expected_revision: input.expectedRevision,
        p_keep_snapshot_id: sqlNull(input.keepSnapshotId),
        p_kind: input.kind,
        p_name: sqlNull(input.name),
        p_snapshot_id: input.id,
        p_trip_id: tripId,
        p_workspace_id: workspaceId,
      }));
    },

    async deleteSnapshot(tripId: string, snapshotId: string): Promise<void> {
      unwrap(await client.rpc("trip_snapshot_delete", {
        p_snapshot_id: snapshotId, p_trip_id: tripId, p_workspace_id: workspaceId,
      }));
    },

    /** Records that these places' Google coordinates were fetched just now (the `trip_place_fetches` table). */
    async markPlacesFetched(tripId: string, placeIds: string[]): Promise<void> {
      unwrap(await client.rpc("trip_places_mark_fetched", { p_place_ids: placeIds, p_trip_id: tripId, p_workspace_id: workspaceId }));
    },

    /** When each place's Google coordinates were last fetched, by place id (read before a duplicate or restore). */
    async placeFetchDates(tripId: string): Promise<Map<string, string>> {
      const rows = unwrap(await client.rpc("trip_place_fetch_dates", { p_trip_id: tripId, p_workspace_id: workspaceId }));

      return new Map((rows ?? []).map((row) => [row.place_id, row.fetched_at]));
    },

    /**
     * Writes back fetch dates read with `placeFetchDates`, for places whose coordinates are still Google's.
     * The database never stores one later than now or later than a date already there.
     */
    async keepPlaceFetches(tripId: string, fetches: { placeId: string, fetchedAt: string }[]): Promise<void> {
      if (fetches.length === 0) {
        return;
      }

      unwrap(await client.rpc("trip_places_keep_fetched", {
        p_fetches: fetches.map(({ fetchedAt, placeId }) => ({ fetched_at: fetchedAt, place_id: placeId })),
        p_trip_id: tripId,
        p_workspace_id: workspaceId,
      }));
    },

    /** Places whose Google coordinates were fetched before `before`, or at an unknown time; oldest first. */
    async stalePlaces(tripId: string, before: Date, limit: number): Promise<{ id: string, googlePlaceId: string | null }[]> {
      const rows = unwrap(await client.rpc("trip_places_stale", {
        p_before: before.toISOString(), p_limit: limit, p_trip_id: tripId, p_workspace_id: workspaceId,
      }));

      return (rows ?? []).map((row) => ({ googlePlaceId: row.google_place_id, id: row.id }));
    },

    /** The database's change-set allowlist for one table (parity tests). */
    async mutableColumns(table: string): Promise<string[] | null> {
      return unwrap(await client.rpc("trip_mutable_columns", { p_table: table }));
    },
  };
}

export type TripsRepository = ReturnType<typeof createTripsRepository>;

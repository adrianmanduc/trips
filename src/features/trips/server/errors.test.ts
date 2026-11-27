import { describe, expect, it, vi } from "vitest";

import { AccessDeniedError } from "@/features/access/authorize";
import { ApiError } from "@/lib/api/errors";

import { TripError, toApiError } from "./errors";
import { PlacesLookupError } from "./places-lookup";
import { mapDatabaseError } from "./repository";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ Logger: { error: vi.fn() } }));

describe("database error mapping", () => {
  it.each([
    [{ code: "TR404" }, "not_found", undefined],
    [{ code: "TR409", details: "expected 4, current 5" }, "conflict", "stale"],
    [{ code: "TR409", details: "trip_places" }, "conflict", "stale_version"],
    [{ code: "TR409", details: "trip_places.id" }, "conflict", "duplicate_id"],
    [{ code: "TR409", details: "op_key" }, "conflict", "operation_key_reused"],
    [{ code: "TR422", details: "trip_todos.status" }, "invalid", "invalid_change"],
    [{ code: "23503", message: "insert violates foreign key constraint \"trip_sections_accommodation_fk\"" }, "invalid", "invalid_reference"],
    [{ code: "23505", message: "duplicate key value violates unique constraint \"trip_sections_one_per_date\"" }, "invalid", "duplicate"],
  ])("maps %o", (error, kind, code) => {
    const mapped = mapDatabaseError(error);

    expect(mapped).toBeInstanceOf(TripError);
    expect(mapped).toMatchObject({ kind });

    if (code) {
      expect((mapped as TripError).details?.code).toBe(code);
    }
  });

  it("keeps constraint names but never Postgres detail text", () => {
    const mapped = mapDatabaseError({
      code: "23505",
      details: "Key (trip_id, date)=(abc, SENTINEL-DATE) already exists.",
      message: "duplicate key value violates unique constraint \"trip_sections_one_per_date\"",
    }) as TripError;

    expect(mapped.details).toEqual({ code: "duplicate", field: "trip_sections_one_per_date", issues: undefined });
    expect(JSON.stringify(mapped)).not.toContain("SENTINEL");
  });

  it("hides unknown database errors behind a generic error", () => {
    const mapped = mapDatabaseError({ code: "XX000", message: "SENTINEL internal" });

    expect(mapped).not.toBeInstanceOf(TripError);
    expect(mapped.message).not.toContain("SENTINEL");
  });
});

describe("API error mapping", () => {
  it.each([
    [new AccessDeniedError("not_found"), 404],
    [new AccessDeniedError("forbidden"), 403],
    [TripError.notFound(), 404],
    [TripError.stale(), 409],
    [TripError.invalid("invalid_change"), 422],
    [new PlacesLookupError("refused"), 503],
  ])("maps %s to %i", (error, status) => {
    const mapped = toApiError(error);

    expect(mapped).toBeInstanceOf(ApiError);
    expect((mapped as ApiError).status).toBe(status);
  });
});

import { AccessDeniedError } from "@/features/access/authorize";
import { ApiError } from "@/lib/api/errors";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";

import type { TripDocumentIssue } from "../domain/document-issues";

/**
 * Trip errors are transport-neutral so the web API and MCP map them the same
 * way. `details` holds only codes and identifiers (column or constraint
 * names), never submitted values.
 */
export type TripErrorKind = "not_found" | "conflict" | "invalid";

export type TripErrorDetails = {
  code: string,
  field?: string,
  issues?: TripDocumentIssue[]
};

export class TripError extends Error {
  constructor(
    public readonly kind: TripErrorKind,
    message: string,
    public readonly details?: TripErrorDetails,
  ) {
    super(message);
    this.name = "TripError";
  }

  static notFound() {
    return new TripError("not_found", "Not found");
  }

  /** The trip's revision moved on since the edit was prepared; reload and try again. */
  static stale() {
    return new TripError("conflict", "The trip changed since this edit was prepared", { code: "stale" });
  }

  /** One record's version moved on (someone edited it meanwhile). */
  static staleVersion(field?: string) {
    return new TripError("conflict", "The record changed since this edit was prepared", { code: "stale_version", field });
  }

  /** A create used an id that already exists. */
  static duplicateId(field?: string) {
    return new TripError("conflict", "This id is already used", { code: "duplicate_id", field });
  }

  /** An operation key was reused for a different kind of request. */
  static operationKeyReused() {
    return new TripError("conflict", "This operation key was used for another request", { code: "operation_key_reused" });
  }

  static invalid(code: string, field?: string, issues?: TripDocumentIssue[]) {
    return new TripError("invalid", "Invalid trip change", { code, field, issues });
  }
}

/** A trip that does not exist for this viewer (missing, deleted, another workspace or trip). */
export function isTripNotFound(error: unknown): boolean {
  return (error instanceof TripError && error.kind === "not_found")
    || (error instanceof AccessDeniedError && error.reason === "not_found");
}

/** Maps trip and access errors to API errors; anything else stays unknown (500). */
export function toApiError(error: unknown): unknown {
  if (error instanceof AccessDeniedError) {
    return error.reason === "not_found" ? ApiError.notFound() : ApiError.forbidden();
  }

  if (error instanceof TripError) {
    switch (error.kind) {
      case "not_found":
        return ApiError.notFound();
      case "conflict":
        return ApiError.conflict(error.message, error.details);
      default:
        return new ApiError(HTTP_STATUS_CODES.VALIDATION_ERROR, error.message, error.details);
    }
  }

  return error;
}

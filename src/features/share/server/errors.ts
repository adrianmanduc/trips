import "server-only";

import { AccessDeniedError } from "@/features/access/authorize";
import { ApiError } from "@/lib/api/errors";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";
import { Logger } from "@/lib/logger";

/** A share-link request the database refused, e.g. `password` or `too_many_links`. */
export class ShareLinkInvalidError extends Error {
  constructor(public readonly code: string) {
    super("Invalid share link request");
    this.name = "ShareLinkInvalidError";
  }
}

type DatabaseError = { code?: string, details?: string | null };

/**
 * A share-link function's error as an application error. The functions raise
 * TR404 for a link or trip outside the workspace (never revealing which) and
 * TR422 with a fixed code in `details`; nothing else is passed on.
 */
export function mapShareDatabaseError(error: DatabaseError): Error {
  switch (error.code) {
    case "TR404":
      return new AccessDeniedError("not_found");
    case "TR422":
      return new ShareLinkInvalidError(error.details ?? "invalid");
    default:
      Logger.error("Share link database call failed", { data: { code: error.code } });
      return new Error("Share link database call failed");
  }
}

/** Share-link and access errors as API errors; anything else stays unknown (500). */
export function toShareApiError(error: unknown): unknown {
  if (error instanceof AccessDeniedError) {
    return error.reason === "not_found" ? ApiError.notFound() : ApiError.forbidden();
  }

  if (error instanceof ShareLinkInvalidError) {
    return new ApiError(HTTP_STATUS_CODES.VALIDATION_ERROR, error.message, { code: error.code });
  }

  return error;
}

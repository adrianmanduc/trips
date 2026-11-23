import { TRIP_DOCUMENT_LIMITS } from "../schema/limits";
import { TRIP_SCHEMA_VERSION, tripDocumentSchema } from "../schema/trip-document";

import { MAX_ISSUES, formatPath } from "./document-issues";
import { validateTripDocument } from "./validate-trip-document";

import type { TripDocumentIssue, TripDocumentIssueCode } from "./document-issues";
import type { TripDocument } from "../schema/trip-document";
import type { z } from "zod";

export type ParseTripDocumentResult =
  | { ok: true, document: TripDocument }
  | { ok: false, issues: TripDocumentIssue[] };

/** The envelope a share-link viewer download uses; never importable. */
export const VIEWER_SNAPSHOT_FORMAT = "trip-share";

const fail = (code: TripDocumentIssueCode, path = ""): ParseTripDocumentResult => ({
  issues: [{ code, path }],
  ok: false,
});

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toIssue(issue: z.core.$ZodIssue): TripDocumentIssue {
  const path = formatPath(issue.path);

  switch (issue.code) {
    case "invalid_type":
      return { code: issue.input === undefined ? "required" : "invalid_type", path };
    case "too_big":
      return { code: issue.origin === "array" ? "too_many" : "too_long", path };
    case "too_small":
      return { code: "too_short", path };
    case "invalid_format":
      return { code: "invalid_format", path };
    case "unrecognized_keys":
      return { code: "unknown_field", path: formatPath([...issue.path, issue.keys[0] ?? ""]) };
    default:
      return { code: "invalid_value", path };
  }
}

/**
 * Validates an already-parsed JSON value as Trip JSON v1: version and
 * envelope, then shape, then meaning (references, dates, zones, order).
 */
export function parseTripDocumentValue(value: unknown): ParseTripDocumentResult {
  if (!isPlainObject(value)) {
    return fail("not_an_object");
  }

  if (value.format === VIEWER_SNAPSHOT_FORMAT) {
    return fail("viewer_snapshot", "format");
  }

  if (!("schemaVersion" in value)) {
    return fail("missing_version", "schemaVersion");
  }

  if (value.schemaVersion !== TRIP_SCHEMA_VERSION) {
    return fail("unsupported_version", "schemaVersion");
  }

  // reportInput lets "missing" be told apart from "wrong type"; the input is
  // only inspected here and never copied into an issue.
  const parsed = tripDocumentSchema.safeParse(value, { reportInput: true });

  if (!parsed.success) {
    return { issues: parsed.error.issues.slice(0, MAX_ISSUES).map(toIssue), ok: false };
  }

  const issues = validateTripDocument(parsed.data);

  return issues.length > 0 ? { issues, ok: false } : { document: parsed.data, ok: true };
}

/**
 * Parses Trip JSON text. The size cap applies before parsing, so a huge
 * upload never reaches `JSON.parse`.
 */
export function parseTripDocument(text: string): ParseTripDocumentResult {
  if (new TextEncoder().encode(text).byteLength > TRIP_DOCUMENT_LIMITS.maxBytes) {
    return fail("too_large");
  }

  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    return fail("invalid_json");
  }

  return parseTripDocumentValue(value);
}

import { isHttpClientError } from "@/lib/http";

/** A document issue from the server: a code and the Trip JSON path it applies to. Never a value. */
export type SaveIssue = { code: string, path: string };

/**
 * Why a save was refused, in the terms an edit sheet acts on:
 * - `conflict`: the trip or the record changed since it was loaded (409);
 *   the sheet keeps the input and offers to reload.
 * - `invalid`: the edit would make the trip invalid (422); `issues` name
 *   document paths the sheet maps to its fields.
 * - `failed`: anything else (offline, server error, no permission).
 */
export type SaveError =
  | { kind: "conflict" }
  | { kind: "invalid", code: string | null, issues: SaveIssue[] }
  | { kind: "failed", error: unknown };

type ErrorBody = { details?: { code?: unknown, issues?: unknown } };

function issuesOf(value: unknown): SaveIssue[] {
  return Array.isArray(value)
    ? value.filter((issue): issue is SaveIssue => typeof issue?.code === "string" && typeof issue?.path === "string")
    : [];
}

export function toSaveError(error: unknown): SaveError {
  if (!isHttpClientError(error) || !error.response) {
    return { error, kind: "failed" };
  }

  const { data, status } = error.response as { status: number, data?: ErrorBody };

  if (status === 409) {
    return { kind: "conflict" };
  }

  if (status === 422 || status === 400) {
    const code = typeof data?.details?.code === "string" ? data.details.code : null;

    return { code, issues: issuesOf(data?.details?.issues), kind: "invalid" };
  }

  return { error, kind: "failed" };
}

/**
 * The issues that belong to one record's form: those whose path starts with
 * the record's document path (e.g. `sections[3]`), with that prefix removed
 * so a form matches its own field names (`title`, `details.planB.text`).
 */
export function issuesFor(issues: SaveIssue[], recordPath: string): SaveIssue[] {
  return issues
    .filter((issue) => issue.path === recordPath || issue.path.startsWith(`${recordPath}.`))
    .map((issue) => ({ ...issue, path: issue.path.slice(recordPath.length).replace(/^\./, "") }));
}

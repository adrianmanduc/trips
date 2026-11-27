/**
 * Problems found in a Trip JSON document. An issue carries only a code and a
 * path, never the submitted value, so private data never ends up in error
 * messages or logs. The UI maps codes to copy in `messages/`.
 */
export type TripDocumentIssueCode =
  // Before or instead of schema validation
  | "too_large"
  | "invalid_json"
  | "not_an_object"
  | "viewer_snapshot"
  | "missing_version"
  | "unsupported_version"
  /** Made by a newer version of the app than this one. */
  | "newer_version"
  // Shape
  | "required"
  | "invalid_type"
  | "invalid_value"
  | "invalid_format"
  | "unknown_field"
  | "too_short"
  | "too_long"
  | "too_many"
  // Meaning
  | "duplicate_id"
  | "unknown_reference"
  /** The same record listed twice where each may appear once (a day's weather places). */
  | "duplicate_reference"
  | "invalid_date"
  | "invalid_time_zone"
  | "invalid_currency"
  | "invalid_budget_settings"
  | "end_before_start"
  | "window_too_long"
  | "dated_day_without_dates"
  | "date_outside_window"
  | "duplicate_date"
  | "dates_out_of_order"
  | "ambiguous_local_time"
  | "nonexistent_local_time"
  | "done_without_completion"
  | "note_item_other_day";

export type TripDocumentIssue = {
  code: TripDocumentIssueCode,
  /** Where in the document, e.g. `sections[2].items[0].start.date`. */
  path: string
};

/** Stop collecting after this many issues; the rest add no information. */
export const MAX_ISSUES = 100;

export function formatPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((result, segment) => {
    if (typeof segment === "number") {
      return `${result}[${segment}]`;
    }

    const key = String(segment);

    return result ? `${result}.${key}` : key;
  }, "");
}

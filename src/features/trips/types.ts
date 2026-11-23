import type { TripDayState } from "./domain/current-day";
import type { DateRangePlan } from "./domain/date-range";
import type { TripDocumentIssue } from "./domain/document-issues";
import type { SharedTripView } from "./domain/project-trip";
import type { TripDocumentSummary } from "./domain/summary";
import type { TodoStatus, TripDocument, TripStatus } from "./schema/trip-document";

/** One row of the workspace trip list. */
export type TripListItem = {
  id: string,
  slug: string,
  title: string,
  status: TripStatus,
  summary: string | null,
  startDate: string | null,
  endDate: string | null,
  windowMonth: number | null,
  windowYear: number | null,
  timeZone: string,
  revision: number,
  updatedAt: string
};

/**
 * A trip as one viewer may see it. Workspace members also get the revision
 * and record versions needed to edit safely. Share-link viewers get the
 * complete trip or its shareable part; `content` says which without naming
 * an access level, so pages never show or leak one. `today` is computed on
 * the server in the trip's time zone.
 */
export type TripReadModel =
  | {
    audience: "member",
    trip: TripDocument,
    revision: number,
    versions: Record<string, number>,
    today: TripDayState
  }
  | { audience: "viewer", content: "complete", trip: TripDocument, today: TripDayState }
  | { audience: "viewer", content: "shareable", trip: SharedTripView, today: TripDayState };

export type ImportPreview =
  | { ok: true, summary: TripDocumentSummary }
  | { ok: false, issues: TripDocumentIssue[] };

export type DateRangePreview = Omit<DateRangePlan, "order"> & {
  /** Confirm with this revision; a concurrent edit makes the preview stale. */
  revision: number
};

export type TodoStatusResult = {
  id: string,
  status: TodoStatus,
  completedAt: string | null,
  version: number
};

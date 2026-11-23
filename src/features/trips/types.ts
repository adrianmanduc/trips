import type { TripDayState } from "./domain/current-day";
import type { DateRangePlan } from "./domain/date-range";
import type { TripDocumentIssue } from "./domain/document-issues";
import type { SharedTripView } from "./domain/project-trip";
import type { TripDocumentSummary } from "./domain/summary";
import type { TripPhase } from "./domain/trip-list";
import type { TodoStatus, TripDocument, TripStatus } from "./schema/trip-document";

/** One trip as stored, before the list adds where it sits in time. */
export type TripListRow = {
  id: string,
  slug: string,
  title: string,
  status: TripStatus,
  summary: string | null,
  /** ISO 3166-1 alpha-2 codes, in the planner's order. */
  countries: string[],
  startDate: string | null,
  endDate: string | null,
  windowMonth: number | null,
  windowYear: number | null,
  timeZone: string,
  revision: number,
  updatedAt: string
};

/** One row of the workspace trip list. */
export type TripListItem = TripListRow & {
  phase: TripPhase,
  /** For a trip in progress: today's day number and the planned day for it, if any. */
  today: { dayNumber: number, sectionId: string | null, title: string | null } | null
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
  /** `upgradedFrom`: the file's older Trip JSON version, upgraded on import; null when current. */
  | { ok: true, summary: TripDocumentSummary, upgradedFrom: number | null }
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

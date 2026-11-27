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

/**
 * Why a snapshot exists: saved by hand (`manual`, kept until deleted) or
 * automatically before a change that rewrites a lot at once.
 */
export const TRIP_SNAPSHOT_KINDS = ["manual", "before_import", "before_dates", "before_restore", "before_mcp"] as const;

export type TripSnapshotKind = (typeof TRIP_SNAPSHOT_KINDS)[number];

/** A saved version of a trip, as its planners see it in Settings. */
export type TripSnapshotListItem = {
  id: string,
  kind: TripSnapshotKind,
  name: string | null,
  createdAt: string,
  /** Saved by the person asking (otherwise by another member, or automatically for them). */
  byYou: boolean
};

/** What restoring a snapshot would bring back, next to the trip as it is now. */
export type RestorePreview = {
  snapshot: TripDocumentSummary,
  current: TripDocumentSummary,
  /** The snapshot's older Trip JSON version, upgraded on the way in; null when current. */
  upgradedFrom: number | null,
  /** Restore with this revision; a concurrent edit makes the preview stale. */
  revision: number
};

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

/** A place Google suggests for what a planner typed. */
export type PlaceSuggestion = {
  googlePlaceId: string,
  /** The place's name as Google suggests it. */
  name: string,
  /** Where it is (town, region), when Google says. */
  detail?: string
};

/** Where a Google place is. The coordinates may be kept for 30 days at most; the id for good. */
export type LocatedPlace = {
  googlePlaceId: string,
  position: { lat: number, lng: number },
  address?: string
};

/**
 * What the browser needs to draw a map with the configured provider. Handed
 * out by the server when a map is about to be shown (`openMap`), after the
 * load was counted; never part of a page.
 */
export type MapAccess = {
  provider: "google",
  google: {
    /** Browser key, restricted to this site and the Maps JavaScript API. */
    apiKey: string,
    /** Map ID (JavaScript, vector); the custom markers need one. */
    mapId: string
  }
};

/** What a lookup found for one of the things asked about, if anything. `index`: its position in the request. */
export type FoundTarget = { index: number, found: LocatedPlace | null };

/** What a refresh of the trip's Google coordinates did. `more`: others are still due; ask again. */
export type PlacesRefreshResult = { refreshed: number, removed: number, more: boolean };

import { compareDates } from "@/utils/calendar-dates";

import { localDateAt } from "./local-time";

import type { TripStatus } from "../schema/trip-document";

/** Where a trip sits on the trip list, relative to today in the trip's own time zone. */
export type TripPhase = "now" | "upcoming" | "later" | "past";

export type TripListPhaseInput = {
  status: TripStatus,
  timeZone: string,
  startDate: string | null,
  endDate: string | null,
  windowMonth: number | null,
  windowYear: number | null
};

/**
 * - `now`: today falls within the trip's dates.
 * - `upcoming`: exact dates, not started yet.
 * - `later`: a month without a past year, or no dates at all.
 * - `past`: ended, a month in a past year, or archived.
 */
export function tripPhase(trip: TripListPhaseInput, now: Date): TripPhase {
  if (trip.status === "archived") {
    return "past";
  }

  const today = localDateAt(now, trip.timeZone);

  if (trip.startDate && trip.endDate) {
    if (compareDates(today, trip.startDate) < 0) {
      return "upcoming";
    }

    return compareDates(today, trip.endDate) > 0 ? "past" : "now";
  }

  if (trip.windowMonth && trip.windowYear) {
    const [year, month] = today.split("-").map(Number);
    const isPast = trip.windowYear < year || (trip.windowYear === year && trip.windowMonth < month);

    return isPast ? "past" : "later";
  }

  return "later";
}

type Sortable = TripListPhaseInput & { phase: TripPhase, title: string, updatedAt: string };

export type TripListGroups<T> = Record<TripPhase, T[]>;

const byTitle = (a: Sortable, b: Sortable) => a.title.localeCompare(b.title);
const monthKey = (trip: Sortable) => (trip.windowYear ?? 9999) * 100 + (trip.windowMonth ?? 99);

/**
 * When a past trip ended, comparable across kinds: the end date, or the end
 * of its month ("YYYY-MM-31" sorts after every day of that month), or ""
 * for trips with no dates (archived drafts), which sort last.
 */
const endedKey = (trip: Sortable) => {
  if (trip.endDate) {
    return trip.endDate;
  }

  return trip.windowYear && trip.windowMonth
    ? `${trip.windowYear}-${String(trip.windowMonth).padStart(2, "0")}-31`
    : "";
};

const ORDER: Record<TripPhase, (a: Sortable, b: Sortable) => number> = {
  // Soonest first.
  now: (a, b) => compareDates(a.startDate ?? "", b.startDate ?? "") || byTitle(a, b),
  upcoming: (a, b) => compareDates(a.startDate ?? "", b.startDate ?? "") || byTitle(a, b),
  // Months in calendar order, then trips without dates, most recently edited first.
  later: (a, b) => monthKey(a) - monthKey(b) || b.updatedAt.localeCompare(a.updatedAt),
  // Most recent first.
  past: (a, b) => endedKey(b).localeCompare(endedKey(a)) || b.updatedAt.localeCompare(a.updatedAt),
};

/** Splits list items into their phases, each in the order the list shows it. */
export function groupTrips<T extends Sortable>(trips: readonly T[]): TripListGroups<T> {
  const groups: TripListGroups<T> = { later: [], now: [], past: [], upcoming: [] };

  for (const trip of trips) {
    groups[trip.phase].push(trip);
  }

  for (const phase of Object.keys(groups) as TripPhase[]) {
    groups[phase].sort(ORDER[phase]);
  }

  return groups;
}

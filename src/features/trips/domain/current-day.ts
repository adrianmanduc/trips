import { compareDates, daysBetween } from "@/utils/calendar-dates";

import { localDateAt } from "./local-time";

export type TripDayInput = {
  timeZone: string,
  /** Exact trip dates; null for a month-only or open window. */
  startDate: string | null,
  endDate: string | null,
  /** Days in display order; `date` is null for undated sections, `timeZone` null on the trip's clock. */
  sections: readonly { id: string, date: string | null, timeZone?: string | null }[]
};

export type TripDayState =
  /** The trip has no exact dates, so there is no "today". */
  | { state: "undated" }
  | { state: "before", today: string, daysUntilStart: number }
  | { state: "after", today: string }
  /**
   * The trip is in progress. `sectionId` is the day for today; on a date with
   * no planned day it is the nearest earlier dated day (null before the first).
   */
  | { state: "during", today: string, dayNumber: number, sectionId: string | null, exactMatch: boolean };

/** The fields `resolveTripDay` needs, from a trip document or the shareable view. */
export function tripDayInput(trip: {
  timeZone: string,
  travelWindow?: { month: number, year?: number } | { startDate: string, endDate: string },
  sections: readonly { id: string, date?: string, timeZone?: string }[]
}): TripDayInput {
  const window = trip.travelWindow && "startDate" in trip.travelWindow ? trip.travelWindow : null;

  return {
    endDate: window?.endDate ?? null,
    sections: trip.sections.map((section) => ({ date: section.date ?? null, id: section.id, timeZone: section.timeZone ?? null })),
    startDate: window?.startDate ?? null,
    timeZone: trip.timeZone,
  };
}

/**
 * Where "today" falls in a trip. Each day is read on its own clock (its time
 * zone, else the trip's), never the device's, so it is right before you land
 * and the same for every viewer, the web app and MCP.
 *
 * Today is the earliest day whose date is today on its own clock. Where two
 * overlap (a Bucharest day still running while it is already the next morning
 * in Sydney), the earlier one holds until it ends where it is: you are still
 * on that day's journey. Before the trip the first day's clock counts, after
 * it the last day's.
 */
export function resolveTripDay(trip: TripDayInput, now: Date): TripDayState {
  const { timeZone: _clock, ...state } = resolveWithClock(trip, now);

  return state as TripDayState;
}

/**
 * The clock the travellers are on now: today's day's time zone (before the
 * trip the first day's, after it the last day's, the trip's when undated).
 * For anything else that needs "today", such as due to-dos.
 */
export function tripClockZone(trip: TripDayInput, now: Date): string {
  return resolveWithClock(trip, now).timeZone;
}

function resolveWithClock(trip: TripDayInput, now: Date): TripDayState & { timeZone: string } {
  if (!trip.startDate || !trip.endDate) {
    return { state: "undated", timeZone: trip.timeZone };
  }

  const zoneOf = (section: { timeZone?: string | null }) => section.timeZone ?? trip.timeZone;
  const dated = trip.sections
    .filter((section): section is { id: string, date: string, timeZone?: string | null } => section.date !== null)
    .toSorted((a, b) => compareDates(a.date, b.date));
  const onItsClock = dated.find((section) => localDateAt(now, zoneOf(section)) === section.date);

  if (onItsClock && compareDates(onItsClock.date, trip.startDate) >= 0 && compareDates(onItsClock.date, trip.endDate) <= 0) {
    return {
      dayNumber: daysBetween(trip.startDate, onItsClock.date) + 1,
      exactMatch: true,
      sectionId: onItsClock.id,
      state: "during",
      timeZone: zoneOf(onItsClock),
      today: onItsClock.date,
    };
  }

  const startZone = zoneOf(dated.find((section) => section.date === trip.startDate) ?? dated[0] ?? { timeZone: null });
  const endZone = zoneOf(dated.findLast((section) => section.date === trip.endDate) ?? dated.at(-1) ?? { timeZone: null });
  const todayAtStart = localDateAt(now, startZone);

  if (compareDates(todayAtStart, trip.startDate) < 0) {
    return { daysUntilStart: daysBetween(todayAtStart, trip.startDate), state: "before", timeZone: startZone, today: todayAtStart };
  }

  const todayAtEnd = localDateAt(now, endZone);

  if (compareDates(todayAtEnd, trip.endDate) > 0) {
    return { state: "after", timeZone: endZone, today: todayAtEnd };
  }

  // A date between planned days: the nearest earlier day, read on its clock.
  const nearest = dated.findLast((section) => compareDates(section.date, localDateAt(now, zoneOf(section))) <= 0) ?? null;
  const nearestToday = nearest ? localDateAt(now, zoneOf(nearest)) : null;
  // Flying west, a day can end on its clock before the next one starts on its own (Auckland's midnight comes
  // eleven hours before Bucharest's): the next planned day up to that date is already the one you are on.
  const next = nearest && nearestToday
    ? dated.find((section) => compareDates(section.date, nearest.date) > 0 && compareDates(section.date, nearestToday) <= 0)
    : undefined;

  if (next) {
    return {
      dayNumber: daysBetween(trip.startDate, next.date) + 1,
      exactMatch: true,
      sectionId: next.id,
      state: "during",
      timeZone: zoneOf(next),
      today: next.date,
    };
  }

  const zone = nearest ? zoneOf(nearest) : trip.timeZone;
  const today = localDateAt(now, zone);

  return {
    dayNumber: daysBetween(trip.startDate, today) + 1,
    exactMatch: false,
    sectionId: nearest?.id ?? null,
    state: "during",
    timeZone: zone,
    today,
  };
}

import { compareDates, daysBetween } from "@/utils/calendar-dates";

import { localDateAt } from "./local-time";

export type TripDayInput = {
  timeZone: string,
  /** Exact trip dates; null for a month-only or open window. */
  startDate: string | null,
  endDate: string | null,
  /** Days in display order; `date` is null for undated sections. */
  sections: readonly { id: string, date: string | null }[]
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
  sections: readonly { id: string, date?: string }[]
}): TripDayInput {
  const window = trip.travelWindow && "startDate" in trip.travelWindow ? trip.travelWindow : null;

  return {
    endDate: window?.endDate ?? null,
    sections: trip.sections.map((section) => ({ date: section.date ?? null, id: section.id })),
    startDate: window?.startDate ?? null,
    timeZone: trip.timeZone,
  };
}

/**
 * Where "today" falls in a trip. "Today" is the calendar date in the trip's
 * own time zone, never the device's, so it is right before you land and the
 * same for every viewer, the web app and MCP.
 */
export function resolveTripDay(trip: TripDayInput, now: Date): TripDayState {
  if (!trip.startDate || !trip.endDate) {
    return { state: "undated" };
  }

  const today = localDateAt(now, trip.timeZone);

  if (compareDates(today, trip.startDate) < 0) {
    return { daysUntilStart: daysBetween(today, trip.startDate), state: "before", today };
  }

  if (compareDates(today, trip.endDate) > 0) {
    return { state: "after", today };
  }

  let nearest: { id: string, date: string } | null = null;

  for (const section of trip.sections) {
    if (!section.date || compareDates(section.date, today) > 0) {
      continue;
    }

    if (!nearest || compareDates(section.date, nearest.date) > 0) {
      nearest = { date: section.date, id: section.id };
    }
  }

  return {
    dayNumber: daysBetween(trip.startDate, today) + 1,
    exactMatch: nearest?.date === today,
    sectionId: nearest?.id ?? null,
    state: "during",
    today,
  };
}

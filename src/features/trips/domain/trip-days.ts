import { daysBetween } from "@/utils/calendar-dates";

import type { TripDayState } from "./current-day";
import type { SharedTripView } from "./project-trip";
import type { TripDocument } from "../schema/trip-document";

/** A trip as any viewer may receive it (members and Full trip: the document; Highlights: the shareable view). */
export type TripView = TripDocument | SharedTripView;

/** How many day colours exist (`--day-1` … `--day-10`); they cycle after that. */
export const DAY_COLOR_COUNT = 10;

export type TripDay = {
  sectionId: string,
  title: string,
  /** `YYYY-MM-DD`, or null for an undated section (ideas, flexible days). */
  date: string | null,
  /** Day N of the trip, counted from the first day; null when undated or the trip has no dates. */
  dayNumber: number | null,
  /** 1 … DAY_COLOR_COUNT by dated-day order; null for undated sections, which stay neutral. */
  color: number | null,
  /** Where the night is spent: the overnight label, else the stay's name or area. */
  overnight: string | null,
  /** The stay differs from the previous day's (moving on to a new place). */
  newStay: boolean,
  isToday: boolean
};

const stayName = (trip: TripView, accommodationId: string | undefined) => {
  const stay = accommodationId ? trip.accommodations.find((candidate) => candidate.id === accommodationId) : undefined;

  return stay ? stay.area ?? stay.name : null;
};

/**
 * The trip's days in order, with what every day list needs: number, colour,
 * where the night is spent, stay changes and today. Pure, so the summary,
 * the day list, the sidebar and (later) map markers agree.
 */
export function describeTripDays(trip: TripView, today: TripDayState): TripDay[] {
  const startDate = trip.travelWindow && "startDate" in trip.travelWindow ? trip.travelWindow.startDate : null;
  const todaySectionId = today.state === "during" && today.exactMatch ? today.sectionId : null;
  let datedIndex = 0;
  let previousStay: string | undefined;

  return trip.sections.map((section) => {
    const color = section.date ? (datedIndex % DAY_COLOR_COUNT) + 1 : null;

    if (section.date) {
      datedIndex += 1;
    }

    // The trip's first hotel is new too: arriving after a travel day is a check-in like any other.
    const newStay = Boolean(section.accommodationId && section.accommodationId !== previousStay);

    if (section.accommodationId) {
      previousStay = section.accommodationId;
    }

    return {
      color,
      date: section.date ?? null,
      dayNumber: section.date && startDate ? daysBetween(startDate, section.date) + 1 : null,
      isToday: section.id === todaySectionId,
      newStay,
      overnight: section.overnight?.label ?? stayName(trip, section.accommodationId),
      sectionId: section.id,
      title: section.title,
    };
  });
}

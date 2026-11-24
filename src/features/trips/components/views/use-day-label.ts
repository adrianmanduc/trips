"use client";

import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";

import type { TripDay } from "../../domain/trip-days";

export type DayLabel = {
  /** What the day is called: its title, or its date while it has no title of its own. */
  title: string,
  /** The date as a second line ("Fri, Nov 20"); null when the title already is the date. */
  when: string | null
};

/**
 * Days created from the trip's dates are titled with their date ("Fri, Nov
 * 20", see `createNewDayTitle`) until someone renames them. Showing that as
 * title and again as date would say the same thing twice, so such a day is
 * labelled once, by its date.
 */
export function useDayLabel() {
  const dates = useCalendarDates();
  const t = useText("trips.trip.day");

  return (day: TripDay): DayLabel => {
    const when = day.date ? dates.day(day.date) : t("undated");

    return day.date && day.title === when ? { title: when, when: null } : { title: day.title, when };
  };
}

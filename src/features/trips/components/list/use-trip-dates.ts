"use client";

import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";

type DatesInput = {
  startDate: string | null,
  endDate: string | null,
  windowMonth: number | null,
  windowYear: number | null
};

/** A trip's dates for display: "Jan 19 – Feb 13, 2027", "March 2027", "March" or "Dates not set". */
export function useTripDates() {
  const dates = useCalendarDates();
  const t = useText("trips.list");

  return ({ endDate, startDate, windowMonth, windowYear }: DatesInput): string => {
    if (startDate && endDate) {
      return dates.range(startDate, endDate);
    }

    if (windowMonth) {
      return dates.month(windowMonth, windowYear);
    }

    return t("noDates");
  };
}

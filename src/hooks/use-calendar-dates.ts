"use client";

import { useFormatter } from "next-intl";

import { useText } from "@/hooks/use-text";

/** A `YYYY-MM-DD` calendar date as an instant at noon UTC, formatted in UTC so no time zone moves it. */
const asUtcNoon = (isoDate: string) => new Date(`${isoDate}T12:00:00Z`);

/**
 * Formats calendar dates (`YYYY-MM-DD`, no time zone): "Jan 19, 2027",
 * "Jan 19 – Feb 13, 2027", "March 2027".
 *
 * Ranges are joined with our own separator instead of `Intl` range
 * formatting: ICU builds differ in the spaces they put around the dash, so
 * the server and the browser would render different text and break
 * hydration.
 */
export function useCalendarDates() {
  const format = useFormatter();
  const t = useText("common.dates");

  const date = (isoDate: string, { year = true }: { year?: boolean } = {}) => format.dateTime(asUtcNoon(isoDate), {
    day: "numeric", month: "short", timeZone: "UTC", ...(year ? { year: "numeric" } : {}),
  });

  return {
    date,
    /** A day of a trip: "Sat, Mar 1". */
    day: (isoDate: string) => format.dateTime(asUtcNoon(isoDate), {
      day: "numeric", month: "short", timeZone: "UTC", weekday: "short",
    }),
    /** Month and optional year: "March 2027" or "March". */
    month: (month: number, year?: number | null) => format.dateTime(new Date(Date.UTC(year ?? 2000, month - 1, 1, 12)), {
      month: "long", timeZone: "UTC", ...(year ? { year: "numeric" } : {}),
    }),
    /**
     * The year is shown once when both dates share it; with `year: false`
     * not at all ("Nov 20 – Nov 23"), for places where it is already known.
     */
    range: (startDate: string, endDate: string, { year = true }: { year?: boolean } = {}) => t("range", {
      end: date(endDate, { year }),
      start: date(startDate, { year: year && startDate.slice(0, 4) !== endDate.slice(0, 4) }),
    }),
  };
}

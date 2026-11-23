import { compareDates, eachDate, isWithin } from "@/utils/calendar-dates";

export type DateRangeSection = {
  id: string,
  /** Null for an undated section. */
  date: string | null
};

export type NextTripWindow =
  | { startDate: string, endDate: string }
  | { month: number, year?: number }
  /** No window at all. */
  | null;

export type DateRangePlan = {
  /** Days whose date fits the new window and stays. */
  keptDays: { sectionId: string, date: string }[],
  /** Days outside the new window; they become undated sections with all content. */
  unscheduledDays: { sectionId: string, previousDate: string }[],
  /** Empty days created for dates in the new window that had none. */
  createdDays: { sectionId: string, date: string, title: string }[],
  /** Every section id in its new order. */
  order: string[]
};

type PlanOptions = {
  newSectionId: () => string,
  /** Localised title for a newly created day (e.g. "Monday 1 February"). */
  newDayTitle: (date: string) => string
};

/**
 * Plans a change of the trip's window. Nothing is deleted: days outside the
 * new dates keep their items, notes and to-dos as undated sections, days that
 * still fit keep their date, and missing dates get new empty days.
 *
 * Resulting order: dated days by date, then sections that were already
 * undated (in their previous order), then the days that just lost their date
 * (in date order). The plan is pure data; the server turns it into one change
 * set and applies it with the revision it was built from, so a concurrent
 * edit fails as stale.
 */
export function planDateRangeChange(
  sections: readonly DateRangeSection[],
  next: NextTripWindow,
  { newDayTitle, newSectionId }: PlanOptions,
): DateRangePlan {
  const exact = next && "startDate" in next ? next : null;

  const keptDays: DateRangePlan["keptDays"] = [];
  const unscheduledDays: DateRangePlan["unscheduledDays"] = [];
  const alreadyUndated: string[] = [];

  for (const section of sections) {
    if (section.date === null) {
      alreadyUndated.push(section.id);
    } else if (exact && isWithin(section.date, exact.startDate, exact.endDate)) {
      keptDays.push({ date: section.date, sectionId: section.id });
    } else {
      unscheduledDays.push({ previousDate: section.date, sectionId: section.id });
    }
  }

  const keptDates = new Set(keptDays.map((day) => day.date));
  const createdDays = exact
    ? eachDate(exact.startDate, exact.endDate)
      .filter((date) => !keptDates.has(date))
      .map((date) => ({ date, sectionId: newSectionId(), title: newDayTitle(date) }))
    : [];

  const datedOrder = [...keptDays, ...createdDays].sort((a, b) => compareDates(a.date, b.date));
  const unscheduledOrder = [...unscheduledDays].sort((a, b) => compareDates(a.previousDate, b.previousDate));

  return {
    createdDays,
    keptDays,
    order: [
      ...datedOrder.map((day) => day.sectionId),
      ...alreadyUndated,
      ...unscheduledOrder.map((day) => day.sectionId),
    ],
    unscheduledDays,
  };
}

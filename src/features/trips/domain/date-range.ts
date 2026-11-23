import { compareDates, eachDate, isWithin } from "./dates";

import type { TripChangeOperation } from "./trip-snapshot";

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
  createdDays: { sectionId: string, date: string }[],
  /** One change set for `trip_apply_changes`, to run with the revision the plan was built from. */
  operations: TripChangeOperation[]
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
 * (in date order). The caller previews the plan, then applies `operations`
 * with the revision it was built from, so a concurrent edit fails as stale.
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
      .map((date) => ({ date, sectionId: newSectionId() }))
    : [];

  const datedOrder = [...keptDays, ...createdDays].sort((a, b) => compareDates(a.date, b.date));
  const unscheduledOrder = [...unscheduledDays].sort((a, b) => compareDates(a.previousDate, b.previousDate));
  const finalOrder = [
    ...datedOrder.map((day) => day.sectionId),
    ...alreadyUndated,
    ...unscheduledOrder.map((day) => day.sectionId),
  ];

  const created = new Map(createdDays.map((day) => [day.sectionId, day.date]));
  const unscheduled = new Set(unscheduledDays.map((day) => day.sectionId));

  const operations: TripChangeOperation[] = [
    {
      op: "upsert",
      row: exact
        ? { end_date: exact.endDate, start_date: exact.startDate, window_month: null, window_year: null }
        : {
          end_date: null,
          start_date: null,
          window_month: next && "month" in next ? next.month : null,
          window_year: next && "month" in next ? next.year ?? null : null,
        },
      table: "trips",
    },
    ...finalOrder.map((sectionId, index): TripChangeOperation => {
      const date = created.get(sectionId);

      if (date !== undefined) {
        return {
          op: "upsert",
          row: { date, id: sectionId, sort_order: index, title: newDayTitle(date) },
          table: "trip_sections",
        };
      }

      return {
        op: "upsert",
        row: unscheduled.has(sectionId)
          ? { date: null, id: sectionId, sort_order: index }
          : { id: sectionId, sort_order: index },
        table: "trip_sections",
      };
    }),
  ];

  return { createdDays, keptDays, operations, unscheduledDays };
}

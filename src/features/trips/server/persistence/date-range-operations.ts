import "server-only";

import type { TripChangeOperation } from "./trip-snapshot";
import type { DateRangePlan, NextTripWindow } from "../../domain/date-range";

/** One change set for a planned date-range change: the trip window, created days, then every day's order. */
export function dateRangeOperations(plan: DateRangePlan, next: NextTripWindow): TripChangeOperation[] {
  const exact = next && "startDate" in next ? next : null;
  const month = next && "month" in next ? next : null;
  const created = new Map(plan.createdDays.map((day) => [day.sectionId, day]));
  const unscheduled = new Set(plan.unscheduledDays.map((day) => day.sectionId));

  return [
    {
      op: "update",
      row: {
        end_date: exact?.endDate ?? null,
        start_date: exact?.startDate ?? null,
        window_month: month?.month ?? null,
        window_year: month?.year ?? null,
      },
      table: "trips",
    },
    ...plan.order.map((sectionId, index): TripChangeOperation => {
      const day = created.get(sectionId);

      if (day) {
        return {
          op: "insert",
          row: { date: day.date, id: sectionId, sort_order: index, title: day.title },
          table: "trip_sections",
        };
      }

      return {
        id: sectionId,
        op: "update",
        row: unscheduled.has(sectionId) ? { date: null, sort_order: index } : { sort_order: index },
        table: "trip_sections",
      };
    }),
  ];
}

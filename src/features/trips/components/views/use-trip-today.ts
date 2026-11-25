"use client";

import { localDateAt } from "../../domain/local-time";
import { useTripContext } from "../shell/trip-context";

/** Today's date (`YYYY-MM-DD`) on the trip's clock, for due and overdue to-dos. */
export function useTripToday(): string {
  const { model } = useTripContext();

  return localDateAt(new Date(), model.trip.timeZone);
}

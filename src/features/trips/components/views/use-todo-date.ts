"use client";

import { useClientNow } from "@/hooks/use-client-now";

import { tripClockZone, tripDayInput } from "../../domain/current-day";
import { localDateAt } from "../../domain/local-time";
import { useTripContext } from "../shell/trip-context";

/** How often the date for due and overdue to-dos is worked out again. */
const STEP_MS = 60_000;

/**
 * Today's date (`YYYY-MM-DD`) on the clock the travellers are on (at home
 * before the trip, the current day's during it), for due and overdue
 * to-dos. The first render uses the server's date (`model.today`), so it
 * matches the page's HTML; then the browser's clock takes over, so a page
 * saved for offline days ago, or left open past midnight, moves on. Null for
 * an undated trip until the browser's clock is known: nothing is overdue yet.
 */
export function useTodoDate(): string | null {
  const { model } = useTripContext();
  const now = useClientNow(STEP_MS);

  if (now) {
    return localDateAt(now, tripClockZone(tripDayInput(model.trip), now));
  }

  return "today" in model.today ? model.today.today : null;
}

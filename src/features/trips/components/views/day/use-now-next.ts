"use client";

import { useClientNow } from "@/hooks/use-client-now";

import { nowAndNext } from "../../../domain/now-next";
import { useOptionalTripContext } from "../../shell/trip-context";

import { timelineEntryId } from "./day-timeline";

import type { DayDetail, DayTimelineRow } from "../../../domain/day-detail";
import type { NowAndNext } from "../../../domain/now-next";

/** How often Now and Next move on. */
const NOW_INTERVAL_MS = 60_000;

/**
 * What is on now and next, on today's day in the Travel layout only (members
 * and share-link viewers alike). Null until the page has mounted, since it
 * reads the browser's clock.
 */
export function useNowAndNext(detail: DayDetail, rows: DayTimelineRow[]): NowAndNext | null {
  const trip = useOptionalTripContext();
  const now = useClientNow(NOW_INTERVAL_MS);
  const { date, id } = detail.section;
  const isToday = Boolean(trip?.days.some((day) => day.sectionId === id && day.isToday));

  if (!trip || trip.layout !== "travel" || !now || !date || !isToday) {
    return null;
  }

  // The day's own clock: a Sydney day's "10:55" is 10:55 in Sydney.
  return nowAndNext(rows, { date, now, timeZone: detail.section.timeZone ?? trip.model.trip.timeZone });
}

/** Scrolls a timeline entry into view and moves focus to it, gently unless motion is reduced. */
export function jumpToEntry(key: string) {
  const entry = document.getElementById(timelineEntryId(key));

  if (!entry) {
    return;
  }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  entry.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
  entry.focus({ preventScroll: true });
}

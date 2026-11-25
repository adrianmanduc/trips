import { daysBetween } from "@/utils/calendar-dates";

import { firstMinutes, itemMinutes } from "./day-detail";
import { localDateAt, minutesNowIn } from "./local-time";

import type { DayTimelineRow } from "./day-detail";

/** A moment on one zone's clock: minutes past midnight of `date` in `timeZone` (may pass 1440 or go below 0). */
type Moment = { date: string, minutes: number, timeZone: string };

/** A row's key on the timeline: the item's id, or the rental and which end. */
export function timelineRowKey(row: DayTimelineRow): string {
  return row.row === "item" ? row.item.id : `${row.rental.id}-${row.kind}`;
}

/** The second `H:MM` in a time label ("~08:30–09:00" → 540), or null. */
function secondMinutes(label: string): number | null {
  const matches = [...label.matchAll(/(\d{1,2}):(\d{2})/g)];
  const match = matches.at(1);

  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** When a row starts and (when it says) ends, each on its own clock; null for a row with no time ("Evening"). */
function spanOf(row: DayTimelineRow, date: string, timeZone: string): { start: Moment, end: Moment | null } | null {
  if (row.row === "car") {
    const minutes = firstMinutes(row.end.time);

    return minutes === null ? null : { end: null, start: { date: row.end.date, minutes, timeZone } };
  }

  const { item } = row;
  const minutes = itemMinutes(item, date);

  if (minutes === null) {
    return null;
  }

  // Mirrors `itemMinutes`: an entry that began on an earlier day (an overnight flight) counts from its arrival.
  const startedEarlier = Boolean(item.start?.date && item.start.date < date);
  const startEnd = startedEarlier ? item.end : item.start;
  const start: Moment = { date: startEnd?.date ?? date, minutes, timeZone: startEnd?.timeZone ?? timeZone };
  const labelEnd = item.timeLabel ? secondMinutes(item.timeLabel) : null;
  let end: Moment | null = null;

  if (labelEnd !== null) {
    // "23:00–01:00" ends after midnight.
    end = { ...start, minutes: labelEnd < start.minutes ? labelEnd + 1440 : labelEnd };
  } else if (!startedEarlier && !item.timeLabel) {
    const endMinutes = firstMinutes(item.end?.time);

    if (endMinutes !== null) {
      end = { date: item.end?.date ?? start.date, minutes: endMinutes, timeZone: item.end?.timeZone ?? timeZone };
    }
  }

  return { end, start };
}

/**
 * Whether `moment` has come by `now`, read on the moment's own clock. Minutes
 * count from midnight of the moment's date in its zone, so a flight leaving
 * Sydney is compared on Sydney's clock and date.
 */
function hasPassed(moment: Moment, now: Date): boolean {
  const elapsedDays = daysBetween(moment.date, localDateAt(now, moment.timeZone));

  return elapsedDays * 1440 + minutesNowIn(now, moment.timeZone) >= moment.minutes;
}

export type NowAndNext = {
  /** Key (`timelineRowKey`) of the entry under way, or null. */
  now: string | null,
  /** Key of the first entry that hasn't started, or null after the last. */
  next: string | null
};

/**
 * What is happening now and next on a day's timeline. Each timed row starts
 * at its time; it ends at the second time in its label ("~08:30–09:00"),
 * else its end time, else when the next timed row starts. Rows with no time
 * ("Evening") are skipped. Now is the last row that has started and not
 * ended; Next is the first that hasn't started. Times are on the trip's
 * clock unless the entry has its own zone (a flight).
 */
export function nowAndNext(rows: DayTimelineRow[], { date, now, timeZone }: { date: string, now: Date, timeZone: string }): NowAndNext {
  const timed = rows.flatMap((row) => {
    const span = spanOf(row, date, timeZone);

    return span ? [{ key: timelineRowKey(row), ...span }] : [];
  });
  let current: string | null = null;
  let next: string | null = null;

  timed.forEach((row, index) => {
    if (!hasPassed(row.start, now)) {
      next ??= row.key;
      return;
    }

    const end = row.end ?? timed[index + 1]?.start ?? null;

    if (!end || !hasPassed(end, now)) {
      current = row.key;
    }
  });

  return { next, now: current };
}

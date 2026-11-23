/**
 * Local calendar dates as `YYYY-MM-DD` strings. Arithmetic runs on UTC
 * midnight so it never depends on the machine's time zone.
 */

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function toUtcMs(value: string): number {
  const match = DATE_PATTERN.exec(value);

  if (!match) {
    return Number.NaN;
  }

  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** True for a well-formed date that exists in the calendar (no 2027-02-30). */
export function isRealDate(value: string): boolean {
  const ms = toUtcMs(value);

  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

export function compareDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function addDays(value: string, days: number): string {
  return new Date(toUtcMs(value) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Every date from `start` to `end`, inclusive. */
export function eachDate(start: string, end: string): string[] {
  const count = daysBetween(start, end);

  return Array.from({ length: Math.max(0, count + 1) }, (_, index) => addDays(start, index));
}

export function isWithin(value: string, start: string, end: string): boolean {
  return value >= start && value <= end;
}

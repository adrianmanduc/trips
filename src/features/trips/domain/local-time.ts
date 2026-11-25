/**
 * Local wall-clock times in IANA zones, using only `Intl`.
 */

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);

  if (!formatter) {
    // Computes calendar fields, never user-facing text, so next-intl's
    // formatter does not apply.
    // eslint-disable-next-line @agm-stack/no-raw-intl-format
    formatter = new Intl.DateTimeFormat("en-CA", {
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
      minute: "2-digit",
      month: "2-digit",
      second: "2-digit",
      timeZone,
      year: "numeric",
    });
    formatterCache.set(timeZone, formatter);
  }

  return formatter;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

type WallClock = { year: number, month: number, day: number, hour: number, minute: number, second: number };

function wallClockAt(instant: number, timeZone: string): WallClock {
  const parts = Object.fromEntries(
    formatterFor(timeZone).formatToParts(new Date(instant)).map((part) => [part.type, part.value]),
  );

  return {
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    month: Number(parts.month),
    second: Number(parts.second),
    year: Number(parts.year),
  };
}

function wallClockAsUtc(clock: WallClock): number {
  return Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second);
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds. */
function offsetAt(instant: number, timeZone: string): number {
  return wallClockAsUtc(wallClockAt(instant, timeZone)) - Math.floor(instant / 1000) * 1000;
}

/** The calendar date (`YYYY-MM-DD`) in `timeZone` at `instant`. */
export function localDateAt(instant: Date, timeZone: string): string {
  const clock = wallClockAt(instant.getTime(), timeZone);

  return `${String(clock.year).padStart(4, "0")}-${String(clock.month).padStart(2, "0")}-${String(clock.day).padStart(2, "0")}`;
}

/** Minutes past midnight on the wall clock in `timeZone` at `instant` (08:30 → 510). */
export function minutesNowIn(instant: Date, timeZone: string): number {
  const clock = wallClockAt(instant.getTime(), timeZone);

  return clock.hour * 60 + clock.minute;
}

export type LocalTimeResolution =
  | { kind: "exact", instant: Date }
  /** The clock went back, so this wall time happens twice (e.g. 02:30 at DST end). */
  | { kind: "ambiguous", instants: [Date, Date] }
  /** The clock jumped forward over this wall time (e.g. 02:30 at DST start). */
  | { kind: "nonexistent" };

/**
 * Resolves a local date and time in a zone to real instants. Offsets a day
 * before and after cover any DST transition near the wall time.
 */
export function resolveLocalTime(date: string, time: string, timeZone: string): LocalTimeResolution {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const dayMs = 24 * 60 * 60 * 1000;
  const offsets = new Set([offsetAt(wall - dayMs, timeZone), offsetAt(wall + dayMs, timeZone)]);

  const instants = [...offsets]
    .map((offset) => wall - offset)
    .filter((instant) => wallClockAsUtc(wallClockAt(instant, timeZone)) === wall)
    .sort((a, b) => a - b);

  const unique = [...new Set(instants)];

  if (unique.length === 0) {
    return { kind: "nonexistent" };
  }

  if (unique.length === 1) {
    return { instant: new Date(unique[0]), kind: "exact" };
  }

  return { instants: [new Date(unique[0]), new Date(unique[1])], kind: "ambiguous" };
}

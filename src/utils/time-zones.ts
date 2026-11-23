export type TimeZoneOption = {
  /** IANA id, e.g. `Europe/Bucharest`; what gets stored. */
  id: string,
  /** e.g. `Bucharest`. */
  city: string,
  /** e.g. `Europe`, or `America / Argentina`; empty for `UTC`. */
  region: string,
  /** e.g. `GMT+2` or `GMT+5:30`: the offset right now (it changes with daylight saving). */
  offset: string,
  /** Minutes east of GMT right now, for sorting. */
  offsetMinutes: number,
  /** Lower-case text the search matches against. */
  search: string
};

const OFFSET = /^GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/;

/**
 * The zone's current offset as "GMT+2". The GMT form is a technical label,
 * the same in every language, so it comes straight from Intl.
 */
function offsetOf(timeZone: string, at: Date): { offset: string, offsetMinutes: number } {
  // eslint-disable-next-line @agm-stack/no-raw-intl-format
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" }).formatToParts(at);
  const offset = parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = OFFSET.exec(offset);
  const minutes = match?.[1] ? (Number(match[2]) * 60 + Number(match[3] ?? 0)) * (match[1] === "-" ? -1 : 1) : 0;

  // Some engines say "GMT+0" for UTC; show one form.
  return { offset: minutes === 0 ? "GMT" : offset, offsetMinutes: minutes };
}

function describe(id: string, at: Date): TimeZoneOption {
  const segments = id.split("/");
  const city = segments.at(-1)?.replaceAll("_", " ") ?? id;
  const region = segments.slice(0, -1).map((segment) => segment.replaceAll("_", " ")).join(" / ");
  const { offset, offsetMinutes } = offsetOf(id, at);

  return {
    city,
    id,
    offset,
    offsetMinutes,
    region,
    search: `${city} ${region} ${id} ${offset}`.toLowerCase(),
  };
}

/** The device's IANA time zone, or UTC when the browser cannot tell. */
export function deviceTimeZone(): string {
  try {
    // Reads the device's zone only; nothing is formatted for display.
    // eslint-disable-next-line @agm-stack/no-raw-intl-format
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * Every IANA zone the browser knows (plus `include`, if missing), west to
 * east by today's offset, then by city.
 */
export function listTimeZones(include: string, at = new Date()): TimeZoneOption[] {
  const ids = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  const all = ids.includes(include) ? ids : [include, ...ids];

  return all
    .map((id) => describe(id, at))
    .sort((a, b) => a.offsetMinutes - b.offsetMinutes || a.city.localeCompare(b.city));
}

/** One zone described the same way, e.g. for showing a stored value. */
export function describeTimeZone(id: string, at = new Date()): TimeZoneOption {
  return describe(id, at);
}

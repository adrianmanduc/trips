import type { TripChange } from "../../schema/trip-changes";
import type { DayDetails } from "../../schema/trip-document";

/** A day's details with a part replaced; empty parts are dropped so the day shows no empty section. */
export function detailsWith(details: DayDetails, patch: Partial<DayDetails>): DayDetails {
  const next: DayDetails = { ...details, ...patch };
  const cleaned: DayDetails = {};

  if (next.optionalIdeas?.some((idea) => idea.trim())) {
    cleaned.optionalIdeas = next.optionalIdeas.map((idea) => idea.trim()).filter(Boolean);
  }

  if (next.planB?.text.trim()) {
    cleaned.planB = { text: next.planB.text.trim(), ...(next.planB.trigger?.trim() ? { trigger: next.planB.trigger.trim() } : {}) };
  }

  const walks = next.walks?.filter((walk) => walk.name.trim());

  if (walks && walks.length > 0) {
    cleaned.walks = walks.map((walk) => Object.fromEntries(
      Object.entries(walk).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value]).filter(([, value]) => value !== ""),
    ) as NonNullable<DayDetails["walks"]>[number]);
  }

  const weather = next.weather;

  if (weather && (weather.forecastText?.trim() || weather.forecastDate || weather.link)) {
    cleaned.weather = {
      ...(weather.forecastText?.trim() ? { forecastText: weather.forecastText.trim() } : {}),
      ...(weather.forecastDate ? { forecastDate: weather.forecastDate } : {}),
      ...(weather.link ? { link: weather.link } : {}),
    };
  }

  if (next.parking?.trim()) {
    cleaned.parking = next.parking.trim();
  }

  return cleaned;
}

/** An update of one day, checked against its version; nothing when no field changed. */
export function sectionUpdate(sectionId: string, fields: Record<string, unknown>, version: number | undefined): TripChange[] {
  if (Object.keys(fields).length === 0) {
    return [];
  }

  return [{
    entity: "section", fields, id: sectionId, op: "update", ...(version === undefined ? {} : { expectedVersion: version }),
  } as TripChange];
}

/**
 * The link changes that turn a day's weather places from `before` into
 * `after`: removed places are unlinked; every remaining place is linked at
 * its new position (linking an already linked place re-orders it), but only
 * when the order or membership changed.
 */
export function weatherPlaceChanges(sectionId: string, before: string[], after: string[]): TripChange[] {
  if (before.length === after.length && before.every((id, index) => after[index] === id)) {
    return [];
  }

  return [
    ...before.filter((id) => !after.includes(id))
      .map((placeId): TripChange => ({ entity: "sectionWeatherPlace", op: "unlink", placeId, sectionId } as TripChange)),
    ...after.map((placeId, sortOrder): TripChange => ({
      entity: "sectionWeatherPlace", op: "link", placeId, sectionId, sortOrder,
    } as TripChange)),
  ];
}

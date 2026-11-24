import { addDays } from "@/utils/calendar-dates";

import type { TripChange } from "../../schema/trip-changes";

/** A hotel created from a day's sheet: the basics only; the Hotels page holds the full details. */
export type NewHotel = {
  id: string,
  name: string,
  area: string,
  checkIn: string,
  checkOut: string,
  /** Also set it as the hotel of the other nights of the stay. */
  coverStay: boolean
};

/** A first draft for a hotel created on `date`: one night, from that day to the next. */
export function newHotelDraft(date: string | undefined): NewHotel {
  return {
    area: "", checkIn: date ?? "", checkOut: date ? addDays(date, 1) : "", coverStay: true, id: crypto.randomUUID(), name: "",
  };
}

/** The dated days whose night falls in the stay (check-in day up to, not including, check-out). */
export function nightsOfStay<T extends { id: string, date?: string }>(days: readonly T[], checkIn: string, checkOut: string): T[] {
  if (!checkIn || !checkOut || checkOut <= checkIn) {
    return [];
  }

  return days.filter((day) => day.date !== undefined && day.date >= checkIn && day.date < checkOut);
}

/** A field error code for the new hotel, or null when it can be saved. */
export function newHotelProblem(hotel: NewHotel): "required" | "checkOutBeforeCheckIn" | null {
  if (!hotel.name.trim()) {
    return "required";
  }

  return hotel.checkIn && hotel.checkOut && hotel.checkOut <= hotel.checkIn ? "checkOutBeforeCheckIn" : null;
}

/**
 * The changes that create the hotel and, with `coverStay`, set it on the
 * stay's other nights (each checked against its version). The day being
 * edited sets it through its own update.
 */
export function newHotelChanges(
  hotel: NewHotel,
  { existingCount, otherNights }: { existingCount: number, otherNights: { id: string, version?: number }[] },
): TripChange[] {
  const create = {
    entity: "accommodation",
    fields: {
      name: hotel.name.trim(),
      sortOrder: existingCount,
      ...(hotel.area.trim() ? { area: hotel.area.trim() } : {}),
      ...(hotel.checkIn ? { checkIn: hotel.checkIn } : {}),
      ...(hotel.checkOut ? { checkOut: hotel.checkOut } : {}),
    },
    id: hotel.id,
    op: "create",
  } as TripChange;

  const nights = hotel.coverStay
    ? otherNights.map(({ id, version }) => ({
      entity: "section", fields: { accommodationId: hotel.id }, id, op: "update", ...(version === undefined ? {} : { expectedVersion: version }),
    } as TripChange))
    : [];

  return [create, ...nights];
}

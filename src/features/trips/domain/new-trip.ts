import { compareDates, daysBetween } from "@/utils/calendar-dates";

import { MAX_WINDOW_DAYS } from "./validate-trip-document";

import type { CreateTripRequest } from "../schema/requests";

/** The New trip form as typed. */
export type NewTripValues = {
  name: string,
  /** ISO 3166-1 alpha-2 codes, in visiting order. */
  countries: string[],
  /** Both empty, or both set: dates are optional when creating a trip. */
  startDate: string,
  endDate: string,
  timeZone: string,
  /** The travellers rent a car on this trip. */
  rentsCar: boolean
};

export type NewTripErrorKey = "nameRequired" | "startRequired" | "endRequired" | "endBeforeStart" | "tooLong";
type Errors = Partial<Record<keyof NewTripValues, NewTripErrorKey>>;

/** Checks the form; the server validates again, this only gives fast, specific feedback. */
export function validateNewTrip(values: NewTripValues): Errors {
  const errors: Errors = {};

  if (!values.name.trim()) {
    errors.name = "nameRequired";
  }

  // Dates are optional, but half a range is a mistake worth pointing out.
  if (values.startDate || values.endDate) {
    if (!values.startDate) {
      errors.startDate = "startRequired";
    }

    if (!values.endDate) {
      errors.endDate = "endRequired";
    } else if (values.startDate && compareDates(values.endDate, values.startDate) < 0) {
      errors.endDate = "endBeforeStart";
    } else if (values.startDate && daysBetween(values.startDate, values.endDate) > MAX_WINDOW_DAYS) {
      errors.endDate = "tooLong";
    }
  }

  return errors;
}

export function toCreateTripRequest(values: NewTripValues, operationKey: string): CreateTripRequest {
  const base = {
    countries: values.countries as CreateTripRequest["countries"],
    operationKey,
    rentsCar: values.rentsCar,
    timeZone: values.timeZone,
    title: values.name.trim(),
  };

  return values.startDate && values.endDate
    ? { ...base, travelWindow: { endDate: values.endDate, startDate: values.startDate } }
    : base;
}

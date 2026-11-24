"use client";

import { useText } from "@/hooks/use-text";

import { bookingStatusSchema } from "../../schema/trip-document";
import { useTripContext } from "../shell/trip-context";
import { useDayLabel } from "../views/use-day-label";

import type { SelectOption } from "./fields";

/** The trip's days as select options, labelled "Day 3 · Title" (undated days by title). */
export function useDayOptions(): SelectOption[] {
  const tDay = useText("trips.trip.day");
  const { days } = useTripContext();
  const labelOf = useDayLabel();

  return days.map((day) => ({
    label: [day.dayNumber === null ? null : tDay("number", { number: day.dayNumber }), labelOf(day).title].filter(Boolean).join(" · "),
    value: day.sectionId,
  }));
}

/** Booking status choices, labelled as the day and Hotels page show them. */
export function useBookingStatusOptions(): SelectOption[] {
  const tDay = useText("trips.trip.day");

  return bookingStatusSchema.options.map((status) => ({ label: tDay(`bookingStatus.${status}`), value: status }));
}

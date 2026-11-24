"use client";

import { CalendarDaysIcon, MapPinIcon } from "lucide-react";

import { useCountryNames } from "@/hooks/use-country-names";
import { useText } from "@/hooks/use-text";
import { daysBetween } from "@/utils/calendar-dates";

import { useTripDates } from "../list/use-trip-dates";
import { TripIcon } from "../trip-icon";

import type { TripView } from "../../domain/trip-days";

const DOTS_MASK = "radial-gradient(ellipse 65% 90% at 100% 0%, black 0%, transparent 70%)";

/**
 * The top of the Summary: the trip's name, dates, length, countries and
 * summary on a deep sky panel, with the logo's dot grid fading in from the
 * corner.
 */
export function TripHeader({ trip }: { trip: TripView }) {
  const t = useText("trips.list");
  const formatDates = useTripDates();
  const countryName = useCountryNames();
  const window = trip.travelWindow;
  const exact = window && "startDate" in window ? window : null;
  const length = exact ? daysBetween(exact.startDate, exact.endDate) + 1 : null;

  return (
    <header
      className={`
        relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-hero-from to-hero-to px-5 py-6
        text-hero-foreground shadow-[0_14px_32px_-22px_oklch(0.3_0.09_235/0.6)] sm:p-8 dark:shadow-none dark:ring-1 dark:ring-white/8 dark:ring-inset
      `}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-20"
        style={{
          backgroundImage: "radial-gradient(circle, currentcolor 1.1px, transparent 1.6px)",
          backgroundSize: "18px 18px",
          maskImage: DOTS_MASK,
          WebkitMaskImage: DOTS_MASK,
        }}
      />
      <TripIcon className="mb-5 bg-white/15 text-hero-foreground ring-1 ring-white/20 ring-inset" />
      <h1 className="text-3xl font-semibold tracking-tight text-balance wrap-anywhere sm:text-4xl">{trip.title}</h1>
      <ul className="mt-3 flex flex-col gap-1.5 text-base text-hero-muted sm:flex-row sm:flex-wrap sm:gap-x-5">
        <li className="flex items-center gap-2">
          <CalendarDaysIcon aria-hidden="true" className="size-4 shrink-0 opacity-80" />
          <span>
            {formatDates({
              endDate: exact?.endDate ?? null,
              startDate: exact?.startDate ?? null,
              windowMonth: window && "month" in window ? window.month : null,
              windowYear: window && "month" in window ? window.year ?? null : null,
            })}
            {length !== null && ` · ${t("length", { count: length })}`}
          </span>
        </li>
        {trip.countries.length > 0 && (
          <li className="flex min-w-0 items-center gap-2">
            <MapPinIcon aria-hidden="true" className="size-4 shrink-0 opacity-80" />
            <span className="wrap-anywhere">{trip.countries.map(countryName).join(", ")}</span>
          </li>
        )}
      </ul>
      {trip.summary && <p className="mt-5 max-w-prose text-base leading-relaxed text-hero-foreground/95">{trip.summary}</p>}
    </header>
  );
}

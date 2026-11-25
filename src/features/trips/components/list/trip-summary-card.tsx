"use client";

import { useCountryNames } from "@/hooks/use-country-names";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { useTripDates } from "./use-trip-dates";

import type { TripDocumentSummary } from "../../domain/summary";

const COUNT_KEYS = [
  "days", "undatedSections", "items", "places", "accommodations", "drivingPlans", "carRentals", "todos", "notes",
  "resources",
  "privateDetails",
] as const satisfies readonly (keyof TripDocumentSummary)[];

/**
 * A whole trip at a glance (title, dates, countries, what it holds), e.g. a
 * file before it's imported or a snapshot before it's restored.
 */
export function TripSummaryCard({ className, label, summary }: { summary: TripDocumentSummary, label: string, className?: string }) {
  const t = useText("trips.import");
  const formatDates = useTripDates();
  const countryName = useCountryNames();
  const window = summary.travelWindow;

  return (
    <div className={cn("rounded-lg border border-border bg-muted/40 p-4", className)}>
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold wrap-anywhere">{summary.title}</p>
      <p className="text-muted-foreground">
        {formatDates({
          endDate: window && "endDate" in window ? window.endDate : null,
          startDate: window && "startDate" in window ? window.startDate : null,
          windowMonth: window && "month" in window ? window.month : null,
          windowYear: window && "month" in window ? window.year ?? null : null,
        })}
      </p>
      {summary.countries.length > 0 && (
        <p className="text-sm text-foreground/80">{summary.countries.map(countryName).join(", ")}</p>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        {COUNT_KEYS.filter((key) => summary[key] > 0).map((key) => (
          <li key={key}>{t(`counts.${key}`, { count: summary[key] })}</li>
        ))}
      </ul>
    </div>
  );
}

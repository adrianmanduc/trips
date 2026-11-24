"use client";

import { BedDoubleIcon } from "lucide-react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { useTripContext } from "../shell/trip-context";
import { useTripPage } from "../shell/use-trip-page";

import { DayBadge } from "./day-badge";
import { TripHeader } from "./trip-header";
import { useDayLabel } from "./use-day-label";

import type { TripDay } from "../../domain/trip-days";

function DayRow({ day, href, route }: { day: TripDay, href: string, route: string | null }) {
  const t = useText("trips.trip.day");
  const label = useDayLabel()(day);

  return (
    <li>
      <Link
        aria-current={day.isToday ? "date" : undefined}
        className={cn(
          `
            flex items-start gap-3 px-4 py-3.5 transition-colors outline-none hover:bg-muted/60
            focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none sm:gap-4
            sm:px-5
          `,
          day.isToday && "bg-brand-subtle/70",
        )}
        href={href}
      >
        <DayBadge className="mt-0.5" isToday={day.isToday} number={day.dayNumber} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {(label.when || day.isToday) && (
            <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              {label.when}
              {day.isToday && <span className="font-semibold text-brand-text">{t("today")}</span>}
            </span>
          )}
          <span className="text-base font-medium wrap-anywhere">{label.title}</span>
          {route && <span className="text-sm wrap-anywhere text-muted-foreground">{route}</span>}
        </span>
        {day.overnight && (
          <span className="mt-0.5 hidden max-w-48 shrink-0 flex-col items-end gap-1 text-end text-sm text-muted-foreground min-[480px]:flex">
            <span className="inline-flex items-center gap-1.5">
              <BedDoubleIcon aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate">{day.overnight}</span>
            </span>
            {day.newStay && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground/80">{t("newStay")}</span>}
          </span>
        )}
      </Link>
    </li>
  );
}

/**
 * The Summary: the trip at a glance, then every day as a row (colour and
 * number, date, title, route, where the night is spent). Rows open the day.
 * Same content in both layouts.
 */
export function SummaryView() {
  const t = useText("trips.trip.summary");
  const { days, layout, model, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const sectionsById = new Map(model.trip.sections.map((section) => [section.id, section]));

  return (
    <div className="flex flex-col gap-8">
      <TripHeader trip={model.trip} />
      <section aria-labelledby="summary-days">
        <h2 className="mb-3 text-lg font-semibold" id="summary-days">{t("daysTitle")}</h2>
        {days.length === 0
          ? <p className="rounded-2xl border border-dashed border-border p-6 text-muted-foreground">{t("noDays")}</p>
          : (
            <ol className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
              {days.map((day) => {
                const section = sectionsById.get(day.sectionId);

                return (
                  <DayRow
                    key={day.sectionId}
                    day={day}
                    href={href(`days/${day.sectionId}`)}
                    route={section?.travel ?? section?.start ?? null}
                  />
                );
              })}
            </ol>
          )}
      </section>
    </div>
  );
}

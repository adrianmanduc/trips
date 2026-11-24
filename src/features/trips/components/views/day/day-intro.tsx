"use client";

import { BedDoubleIcon, CarFrontIcon } from "lucide-react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";

import { useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { PrivateDetails } from "../private-details";
import { useDayLabel } from "../use-day-label";

import { Chip } from "./day-parts";

import type { DayDetail } from "../../../domain/day-detail";
import type { TripDay } from "../../../domain/trip-days";
import type { TripSection } from "../../../schema/trip-document";
import type { ReactNode } from "react";

const PACE_CHIP: Record<NonNullable<TripSection["pace"]>, string> = {
  busy: "bg-pace-busy text-pace-busy-foreground",
  flexible: "bg-pace-travel text-pace-travel-foreground",
  moderate: "bg-pace-moderate text-pace-moderate-foreground",
  relaxed: "bg-pace-relaxed text-pace-relaxed-foreground",
  travel_day: "bg-pace-travel text-pace-travel-foreground",
};

function RhythmCell({ children, label }: { label: string, children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-xl border border-border/80 bg-card/80 px-3 py-2 sm:flex-none sm:px-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm leading-snug font-semibold wrap-anywhere tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * The top of a day, after the guide's day header: day number and date with
 * the theme, the title, the day's description, its rhythm (start, travel,
 * pace and note), and where the night is spent.
 */
export function DayIntro({ day, detail }: { day: TripDay, detail: DayDetail }) {
  const t = useText("trips.trip.day");
  const label = useDayLabel()(day);
  const { layout, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const { section } = detail;
  const meta = [day.dayNumber !== null && t("number", { number: day.dayNumber }), label.when].filter(Boolean).join(" · ");
  const overnight = section.overnight?.kind === "in_transit" || section.overnight?.kind === "none"
    ? section.overnight.label ?? t(`overnightKind.${section.overnight.kind}`)
    : day.overnight;
  const hasRhythm = Boolean(section.start || section.travel || section.pace);

  return (
    <header
      className="scroll-mt-40 rounded-2xl border border-border bg-linear-to-br from-brand-subtle to-card to-70% px-4 py-5 shadow-xs sm:p-6"
      id="day-intro"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          {meta}
          {day.isToday && <Chip className="bg-brand text-brand-foreground">{t("today")}</Chip>}
        </p>
        {section.themeTag && <Chip className="border border-border bg-card text-foreground">{section.themeTag}</Chip>}
      </div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance wrap-anywhere sm:text-3xl">{label.title}</h1>
      {section.summary && <p className="mt-2 max-w-prose text-base leading-relaxed wrap-anywhere text-foreground/85">{section.summary}</p>}
      {hasRhythm && (
        <dl className="mt-4 flex flex-wrap gap-2">
          {section.start && <RhythmCell label={t("rhythm.start")}>{section.start}</RhythmCell>}
          {section.travel && <RhythmCell label={t("rhythm.travel")}>{section.travel}</RhythmCell>}
          {section.pace && (
            <RhythmCell label={t("rhythm.pace")}>
              <Chip className={PACE_CHIP[section.pace]}>{t(`pace.${section.pace}`)}</Chip>
            </RhythmCell>
          )}
        </dl>
      )}
      {section.rhythmNote && <p className="mt-3 max-w-prose text-sm leading-relaxed wrap-anywhere text-muted-foreground">{section.rhythmNote}</p>}
      {(overnight || detail.stay || detail.drivingPlan) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {detail.stay
            ? (
              // The night's hotel, linking to its card on the Hotels page.
              <Link
                className={`
                  touch-target relative inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs
                  font-medium text-brand-text outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring
                `}
                href={`${href("accommodations")}#hotel-${detail.stay.id}`}
              >
                <BedDoubleIcon aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="truncate">{t("hotelChip", { name: detail.stay.name })}</span>
              </Link>
            )
            : overnight && (
              <Chip className="border border-border bg-card py-1 text-foreground">
                <BedDoubleIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
                {t("overnightChip", { place: overnight })}
              </Chip>
            )}
          {detail.drivingPlan && (
            <Link
              className={`
                touch-target relative inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium
                text-brand-text outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring
              `}
              href={`${href("driving")}#drive-${detail.drivingPlan.id}`}
            >
              <CarFrontIcon aria-hidden="true" className="size-3.5" />
              {t("drivingPlanLink")}
            </Link>
          )}
        </div>
      )}
      <PrivateDetails className="mt-4 bg-card/60" target={{ id: section.id, type: "section" }} />
    </header>
  );
}

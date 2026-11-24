"use client";

import { ListOrderedIcon } from "lucide-react";
import { useState } from "react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";

import { describeDayDetail, timelineRows } from "../../../domain/day-detail";
import { useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { DaySection } from "../day/day-parts";
import { DayTimeline } from "../day/day-timeline";
import { DayBadge } from "../day-badge";
import { useDayLabel } from "../use-day-label";

import { GuideEmpty, GuidePage, useScrollToHash } from "./guide-page";

/**
 * The whole trip day by day: each day folds to its date and title, and opens
 * to its description and timeline with a link to the full day. Plan opens
 * every day (planning reads the whole); Travel opens only today.
 */
export function ItineraryView() {
  const t = useText("trips.trip.guides.itinerary");
  const { days, layout, model, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const labelOf = useDayLabel();
  const [open, setOpen] = useState(() => new Set(days.filter((day) => layout === "plan" || day.isToday).map((day) => day.sectionId)));

  const setDayOpen = (id: string, isOpen: boolean) => setOpen((current) => {
    const next = new Set(current);

    if (isOpen) {
      next.add(id);
    } else {
      next.delete(id);
    }

    return next;
  });

  useScrollToHash((id) => setDayOpen(id.replace(/^day-/, ""), true));

  return (
    <GuidePage description={t("description")} icon={ListOrderedIcon} title={t("title")}>
      {days.length === 0 && <GuideEmpty>{t("empty")}</GuideEmpty>}
      {days.map((day) => {
        const detail = describeDayDetail(model.trip, day.sectionId);
        const label = labelOf(day);

        if (!detail) {
          return null;
        }

        return (
          <DaySection
            key={day.sectionId}
            aside={label.when ?? undefined}
            className="scroll-mt-24"
            id={`day-${day.sectionId}`}
            leading={<DayBadge className="size-8" isToday={day.isToday} number={day.dayNumber} />}
            open={open.has(day.sectionId)}
            title={label.title}
            onOpenChange={(isOpen) => setDayOpen(day.sectionId, isOpen)}
          >
            <div className="flex flex-col gap-4">
              {detail.section.summary && (
                <p className="max-w-prose text-sm leading-relaxed wrap-anywhere text-foreground/85">{detail.section.summary}</p>
              )}
              <DayTimeline rows={timelineRows(detail)} />
              <Link
                className={`
                  inline-flex min-h-11 items-center self-start text-sm font-medium text-brand-text underline-offset-4 outline-none
                  hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0
                `}
                href={href(`days/${day.sectionId}`)}
              >
                {t("openDay", { title: label.title })}
              </Link>
            </div>
          </DaySection>
        );
      })}
    </GuidePage>
  );
}

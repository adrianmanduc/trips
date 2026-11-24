"use client";

import { BedDoubleIcon, CalendarDaysIcon } from "lucide-react";
import { useState } from "react";

import { Link } from "@/components/ui/link";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { daysBetween } from "@/utils/calendar-dates";

import { HotelSheet } from "../../edit/hotel-sheet";
import { useCanEdit, useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { DayStay } from "../day/day-stay";
import { DayBadge } from "../day-badge";
import { useDayLabel } from "../use-day-label";

import {
  GuideAddButton, GuideEditButton, GuideEmpty, GuidePage, useScrollToHash
} from "./guide-page";

/**
 * Every hotel of the trip in stay order: its dates and nights, the full
 * details (the same block a day shows), and the days spent there. Each card
 * is the `#hotel-<id>` target of a day's hotel links.
 */
export function HotelsView() {
  const t = useText("trips.trip.guides.hotels");
  const tEdit = useText("trips.edit.guides");
  const canEdit = useCanEdit();
  const [editing, setEditing] = useState<{ hotelId: string | null } | null>(null);
  const dates = useCalendarDates();
  const labelOf = useDayLabel();
  const { days, layout, model, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const sections = model.trip.sections as { id: string, accommodationId?: string }[];
  const hotels = [...model.trip.accommodations].sort((a, b) => (a.checkIn ?? "9999").localeCompare(b.checkIn ?? "9999"));

  useScrollToHash();

  return (
    <GuidePage
      actions={canEdit && <GuideAddButton onClick={() => setEditing({ hotelId: null })}>{tEdit("addHotel")}</GuideAddButton>}
      description={t("description")}
      icon={BedDoubleIcon}
      title={t("title")}
    >
      {editing && <HotelSheet hotelId={editing.hotelId} onClose={() => setEditing(null)} />}
      {hotels.length === 0 && <GuideEmpty>{t("empty")}</GuideEmpty>}
      {hotels.map((hotel) => {
        const staysOn = new Set(sections.filter((section) => section.accommodationId === hotel.id).map((section) => section.id));
        const hotelDays = days.filter((day) => staysOn.has(day.sectionId));
        const nights = hotel.checkIn && hotel.checkOut ? daysBetween(hotel.checkIn, hotel.checkOut) : null;

        return (
          <section
            key={hotel.id}
            aria-label={hotel.name}
            className="flex scroll-mt-24 flex-col gap-4 rounded-2xl border border-border bg-card px-4 py-5 shadow-xs sm:px-5"
            id={`hotel-${hotel.id}`}
          >
            {(hotel.checkIn && hotel.checkOut) || canEdit
              ? (
                <div className="flex items-center gap-2">
                  {hotel.checkIn && hotel.checkOut && (
                    <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                      <CalendarDaysIcon aria-hidden="true" className="size-4 shrink-0" />
                      {dates.range(hotel.checkIn, hotel.checkOut)}
                      {nights !== null && nights > 0 && ` · ${t("nights", { count: nights })}`}
                    </p>
                  )}
                  {canEdit && (
                    <GuideEditButton
                      className="-my-2 ms-auto -me-2"
                      label={tEdit("editHotel", { name: hotel.name })}
                      onClick={() => setEditing({ hotelId: hotel.id })}
                    />
                  )}
                </div>
              )
              : null}
            <DayStay showHotelLink={false} stay={hotel} />
            {hotelDays.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">{t("days")}</p>
                <ul className="flex flex-wrap gap-2">
                  {hotelDays.map((day) => (
                    <li key={day.sectionId}>
                      <Link
                        className={`
                          inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background/60 py-1 ps-1 pe-3 text-sm
                          outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9
                        `}
                        href={href(`days/${day.sectionId}`)}
                      >
                        <DayBadge className="size-7 text-xs" isToday={day.isToday} number={day.dayNumber} />
                        <span className="max-w-48 truncate">{labelOf(day).title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        );
      })}
    </GuidePage>
  );
}

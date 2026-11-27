"use client";

import { BedDoubleIcon } from "lucide-react";
import { useState } from "react";

import { Link } from "@/components/ui/link";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { daysBetween } from "@/utils/calendar-dates";

import { HotelSheet } from "../../edit/hotel-sheet";
import { useCanEdit, useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { DaySection } from "../day/day-parts";
import { DayStay } from "../day/day-stay";
import { DayBadge } from "../day-badge";
import { useDayLabel } from "../use-day-label";

import { GuideWithMap, ShowOnMapButton } from "./guide-map";
import {
  GuideAddButton, GuideEmpty, GuidePage, useScrollToHash
} from "./guide-page";

/** The anchor of a hotel's card, which a day's hotel links open. */
const HOTEL_ANCHOR = /^hotel-/;

/**
 * Every hotel of the trip in stay order, each folded to its name with the
 * dates, nights and area on a second row so the list scans quickly, opening to the full details
 * (the same block a day shows) and the days spent there. In Travel, tonight's
 * hotel is marked and starts open. Each card is the `#hotel-<id>` target of a
 * day's hotel links, which opens it.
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
  const today = days.find((day) => day.isToday)?.sectionId;
  // Tonight's hotel: where today's day sleeps.
  const tonight = today ? sections.find((section) => section.id === today)?.accommodationId : undefined;
  const [open, setOpen] = useState(() => new Set(layout === "travel" && tonight ? [tonight] : []));

  const setHotelOpen = (id: string, isOpen: boolean) => setOpen((current) => {
    const next = new Set(current);

    if (isOpen) {
      next.add(id);
    } else {
      next.delete(id);
    }

    return next;
  });

  useScrollToHash((id) => HOTEL_ANCHOR.test(id) && setHotelOpen(id.replace(HOTEL_ANCHOR, ""), true));

  return (
    <GuidePage
      actions={canEdit && <GuideAddButton onClick={() => setEditing({ hotelId: null })}>{tEdit("addHotel")}</GuideAddButton>}
      description={t("description")}
      icon={BedDoubleIcon}
      title={t("title")}
    >
      {editing && <HotelSheet hotelId={editing.hotelId} onClose={() => setEditing(null)} />}
      {hotels.length === 0 && <GuideEmpty>{t("empty")}</GuideEmpty>}
      <GuideWithMap guide="hotels">
        {hotels.map((hotel) => {
          const staysOn = new Set(sections.filter((section) => section.accommodationId === hotel.id).map((section) => section.id));
          const hotelDays = days.filter((day) => staysOn.has(day.sectionId));
          const nights = hotel.checkIn && hotel.checkOut ? daysBetween(hotel.checkIn, hotel.checkOut) : null;
          const when = [
          // No year: the trip's dates already give it, and the row stays on one line on a phone.
            hotel.checkIn && hotel.checkOut ? dates.range(hotel.checkIn, hotel.checkOut, { year: false }) : null,
            nights !== null && nights > 0 ? t("nights", { count: nights }) : null,
            hotel.area,
          ].filter(Boolean).join(" · ");
          const isTonight = layout === "travel" && hotel.id === tonight;

          return (
            <DaySection
              key={hotel.id}
              stackAside
              aside={(when || isTonight) && (
                <>
                  {isTonight && <span className="font-semibold text-brand-text">{t("tonight")}</span>}
                  {isTonight && when && " · "}
                  {when}
                </>
              )}
              className="scroll-mt-24"
              editLabel={tEdit("editHotel", { name: hotel.name })}
              icon={BedDoubleIcon}
              id={`hotel-${hotel.id}`}
              open={open.has(hotel.id)}
              title={hotel.name}
              onEdit={canEdit ? () => setEditing({ hotelId: hotel.id }) : undefined}
              onOpenChange={(isOpen) => setHotelOpen(hotel.id, isOpen)}
            >
              <div className="flex flex-col gap-4">
                <DayStay showHotelLink={false} showNameAndArea={false} stay={hotel} />
                <ShowOnMapButton name={hotel.name} placeId={hotel.placeId} />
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
              </div>
            </DaySection>
          );
        })}
      </GuideWithMap>
    </GuidePage>
  );
}

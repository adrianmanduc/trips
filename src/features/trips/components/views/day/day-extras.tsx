"use client";

import {
  CloudSunIcon, ExternalLinkIcon, FootprintsIcon, PencilIcon, PlusIcon
} from "lucide-react";

import { Button } from "@/components/ui/button";

import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { weatherLinkFor } from "../../../domain/weather-url";

import { GuideEditButton } from "../guides/guide-page";
import { PrivateDetails } from "../private-details";

import { Chip, ExternalLink, Facts, InsetPanel } from "./day-parts";
import { BOOKING_CHIP } from "./day-stay";

import type { DayDetail } from "../../../domain/day-detail";
import type { TripNote } from "../../../schema/trip-document";

type Section = DayDetail["section"];

/** A section's "Add …" button for Plan editors. */
export function AddRowButton({ children, onClick }: { children: React.ReactNode, onClick: () => void }) {
  return (
    <Button className="self-start" color="secondary" size="sm" variant="outline" onClick={onClick}>
      <PlusIcon aria-hidden="true" />
      {children}
    </Button>
  );
}

/**
 * Bookings for the day: name and status for everyone; detail lines, links
 * and the booking note only in the complete trip. With `onEdit` (Plan
 * editors) each booking gets an edit button and the list an "Add booking";
 * with `onEditNote`, an "Add/Edit booking note" button beside it.
 */
export function DayBookings({
  onEdit, onEditNote, section,
}: { section: Section, onEdit?: (bookingId: string | null) => void, onEditNote?: () => void }) {
  const t = useText("trips.trip.day");
  const tEdit = useText("trips.edit.booking");
  const bookingNote = "bookingNote" in section ? section.bookingNote : undefined;

  return (
    <div className="flex flex-col gap-3">
      {bookingNote && (
        <InsetPanel className="border-callout-todo-border bg-callout-todo">
          <p className="text-xs font-semibold text-foreground/80">{t("bookingNote")}</p>
          <p className="max-w-prose text-sm leading-relaxed wrap-anywhere">{bookingNote}</p>
        </InsetPanel>
      )}
      {section.bookings.length > 0 && (
        <ul className="divide-y divide-border/70">
          {section.bookings.map((booking) => (
            <li key={booking.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="font-medium wrap-anywhere">{booking.name}</span>
                <span className="flex items-center gap-1">
                  <Chip className={BOOKING_CHIP[booking.status]}>{t(`bookingStatus.${booking.status}`)}</Chip>
                  {onEdit && <GuideEditButton className="-my-2 -me-2" label={tEdit("edit", { name: booking.name })} onClick={() => onEdit(booking.id)} />}
                </span>
              </div>
              {"detail" in booking && booking.detail && <p className="text-sm wrap-anywhere text-muted-foreground">{booking.detail}</p>}
              {"link" in booking && booking.link && <ExternalLink className="self-start" href={booking.link}>{t("reservation")}</ExternalLink>}
              <PrivateDetails className="mt-1" target={{ id: booking.id, type: "bookingItem" }} />
            </li>
          ))}
        </ul>
      )}
      {(onEdit || onEditNote) && (
        <div className="flex flex-wrap gap-2">
          {onEdit && <AddRowButton onClick={() => onEdit(null)}>{tEdit("add")}</AddRowButton>}
          {/* The day's private booking note: named for what it does, not hidden behind the heading's pencil. */}
          {onEditNote && (
            <Button className="self-start" color="secondary" size="sm" variant="ghost" onClick={onEditNote}>
              <PencilIcon aria-hidden="true" />
              {bookingNote ? tEdit("editNote") : tEdit("addNote")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Each note kind's colours: the callout it shows in, and the dot that previews it in the kind picker. */
export const NOTE_STYLE: Record<TripNote["kind"], string> = {
  decision: "border-callout-alert-border bg-callout-alert",
  idea: "border-callout-idea-border bg-callout-idea",
  note: "border-callout-tip-border bg-callout-tip",
  open_question: "border-callout-idea-border bg-callout-idea",
  preference: "border-callout-tip-border bg-callout-tip",
  tip: "border-callout-tip-border bg-callout-tip",
  warning: "border-callout-alert-border bg-callout-alert",
};

/**
 * Notes, styled by kind (tips and notes warm, warnings and decisions amber,
 * questions and ideas cool). With `onEdit` (Plan editors) each note gets an
 * edit button and the list an "Add note".
 */
export function DayNotes({ notes, onEdit }: { notes: Pick<TripNote, "id" | "kind" | "text">[], onEdit?: (noteId: string | null) => void }) {
  const t = useText("trips.trip.day");
  const tEdit = useText("trips.edit.note");

  return (
    <div className="flex flex-col gap-3">
      {notes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {notes.map((note) => (
            <li key={note.id}>
              <InsetPanel className={cn(NOTE_STYLE[note.kind], onEdit && "relative pe-12")}>
                {note.kind !== "note" && <p className="text-xs font-semibold text-foreground/80">{t(`noteKind.${note.kind}`)}</p>}
                <p className="max-w-prose text-sm leading-relaxed wrap-anywhere">{note.text}</p>
                {onEdit && <GuideEditButton className="absolute inset-e-1 top-1" label={tEdit("edit")} onClick={() => onEdit(note.id)} />}
              </InsetPanel>
            </li>
          ))}
        </ul>
      )}
      {onEdit && <AddRowButton onClick={() => onEdit(null)}>{tEdit("add")}</AddRowButton>}
    </div>
  );
}

export function DayIdeas({ ideas }: { ideas: string[] }) {
  return (
    <InsetPanel className="border-callout-idea-border bg-callout-idea">
      <ul className="flex max-w-prose list-disc flex-col gap-1.5 ps-5 text-sm marker:text-muted-foreground">
        {ideas.map((idea, index) => <li key={index} className="leading-relaxed wrap-anywhere">{idea}</li>)}
      </ul>
    </InsetPanel>
  );
}

export function DayPlanB({ planB }: { planB: NonNullable<Section["details"]["planB"]> }) {
  return (
    <div className="flex flex-col gap-1">
      {planB.trigger && <p className="text-sm font-semibold">{planB.trigger}</p>}
      <p className={cn("max-w-prose text-sm leading-relaxed wrap-anywhere")}>{planB.text}</p>
    </div>
  );
}

export function DayWalks({ walks }: { walks: NonNullable<Section["details"]["walks"]> }) {
  const t = useText("trips.trip.day.walk");

  return (
    <ul className="divide-y divide-border/70">
      {walks.map((walk, index) => (
        <li key={index} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-2">
            <FootprintsIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <h3 className="font-semibold wrap-anywhere">{walk.name}</h3>
            {walk.grade && <Chip className="bg-priority-must text-priority-must-foreground">{walk.grade}</Chip>}
          </div>
          <Facts
            items={(["distance", "duration", "terrain"] as const)
              .filter((key) => walk[key])
              .map((key) => ({ label: t(key), value: walk[key] }))}
          />
          {walk.notes && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere text-muted-foreground">{walk.notes}</p>}
          {walk.link && <ExternalLink className="self-start" href={walk.link}>{t("details")}</ExternalLink>}
        </li>
      ))}
    </ul>
  );
}

/**
 * The day's forecast note, then one forecast link per weather place (up to
 * ten, in the planner's order), opening the weather app at that place.
 */
export function DayWeather({ places, weather }: { weather: Section["details"]["weather"], places: DayDetail["weatherPlaces"] }) {
  const t = useText("trips.trip.day");
  const dates = useCalendarDates();

  return (
    <div className="flex flex-col gap-3">
      {(weather?.forecastDate || weather?.forecastText) && (
        <div className="flex flex-col gap-0.5">
          {weather.forecastDate && <p className="text-sm text-muted-foreground">{t("forecastFor", { date: dates.day(weather.forecastDate) })}</p>}
          {weather.forecastText && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere">{weather.forecastText}</p>}
        </div>
      )}
      {places.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {places.map((place) => (
            <li key={place.id}>
              <a
                className={`
                  inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background/60 px-3.5 text-sm font-medium
                  outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9
                `}
                href={weatherLinkFor(place)}
                rel="noopener noreferrer"
                target="_blank"
              >
                <CloudSunIcon aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
                {t("forecastAt", { place: place.name })}
                <ExternalLinkIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function hasWeather(weather: Section["details"]["weather"], places: DayDetail["weatherPlaces"]): boolean {
  return places.length > 0 || Boolean(weather?.forecastText);
}

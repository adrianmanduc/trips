"use client";

import {
  BedDoubleIcon, CarFrontIcon, InfoIcon, KeyRoundIcon, MapPinIcon, PlaneIcon, StickyNoteIcon, TicketIcon, UtensilsIcon
} from "lucide-react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import { mapsLinkFor } from "../../../domain/maps-url";
import { timelineRowKey } from "../../../domain/now-next";

import { useOptionalTripContext } from "../../shell/trip-context";
import { useTripBase } from "../../shell/trip-frame";
import { GuideEditButton } from "../guides/guide-page";
import { PrivateDetails } from "../private-details";

import { Chip, ExternalLink } from "./day-parts";

import type { CarEvent, DayTimelineEntry, DayTimelineRow } from "../../../domain/day-detail";
import type { NowAndNext } from "../../../domain/now-next";
import type { TripItem } from "../../../schema/trip-document";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export const TYPE_ICONS: Record<TripItem["type"], LucideIcon> = {
  activity: TicketIcon,
  drive: CarFrontIcon,
  flight: PlaneIcon,
  lodging: BedDoubleIcon,
  meal: UtensilsIcon,
  note: StickyNoteIcon,
  venue: MapPinIcon,
};

const PRIORITY_CHIP: Record<NonNullable<TripItem["priority"]>, string> = {
  booked: "bg-priority-booked text-priority-booked-foreground",
  flexible: "bg-priority-flexible text-priority-flexible-foreground",
  must: "bg-priority-must text-priority-must-foreground",
  optional: "bg-priority-optional text-priority-optional-foreground",
};

/** The free-text time ("~12:30", "Evening"), else the structured start and end times. */
export function timeOf(item: DayTimelineEntry["item"]): string | null {
  if (item.timeLabel) {
    return item.timeLabel;
  }

  const times = [item.start?.time, item.end?.time].filter(Boolean);

  return times.length > 0 ? times.join("–") : null;
}

/** The dot on the spine: meal slots warm, optional steps hollow, everything else Sky. */
function dotClass(item: DayTimelineEntry["item"]): string {
  if (item.type === "meal") {
    return "bg-timeline-meal";
  }

  return item.priority === "optional" ? "border-2 border-timeline-spine bg-card" : "bg-timeline-dot";
}

/** Whether an entry is the one under way or the next to start (today's timeline in Travel). */
export type Mark = "now" | "next";

/** The element id of a timeline entry, which "Jump to now" scrolls to. */
export const timelineEntryId = (key: string) => `timeline-${key}`;

/**
 * What a marked entry adds: an id to jump to, focusable from script only,
 * and `aria-current="time"` on the one under way.
 */
const markProps = (key: string, mark: Mark | undefined) => (mark
  ? { "aria-current": mark === "now" ? ("time" as const) : undefined, id: timelineEntryId(key), tabIndex: -1 }
  : {});

/** Marked entries scroll clear of the pinned day bar and show where focus landed. */
const MARKABLE = "scroll-mt-28 outline-none focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card";

/** The Now dot: Sky, with a soft halo. */
const NOW_DOT = "bg-brand ring-brand/30";

/** "Now" or "Next", beside the entry's time. */
export function MarkChip({ mark }: { mark: Mark }) {
  const t = useText("trips.trip.day.nowNext");

  return (
    <Chip className={mark === "now" ? "bg-brand text-brand-foreground" : "border border-brand/30 text-brand-text"}>
      {t(mark)}
    </Chip>
  );
}

/** A meal option's link to its row on the Restaurants page, when the timeline is inside a trip. */
type OptionHref = (itemId: string, placeId: string) => string;

/** A place's link to the trip map, opened on that place. */
type PlaceHref = (placeId: string) => string;

function TimelineEntry({
  controls, dim = false, entry, mark, onEditNote, optionHref, placeHref,
}: {
  entry: DayTimelineEntry,
  dim?: boolean,
  mark?: Mark,
  controls?: ReactNode,
  onEditNote?: (noteId: string) => void,
  optionHref?: OptionHref,
  placeHref?: PlaceHref
}) {
  const t = useText("trips.trip.day");
  const tNote = useText("trips.edit.note");
  const { item, notes, places } = entry;
  const Icon = TYPE_ICONS[item.type];
  const time = timeOf(item);

  return (
    <li
      className={cn("relative ps-6 pb-6 transition-[opacity,filter] last:pb-1 motion-reduce:transition-none", dim && mark !== "now" && FADED, mark && MARKABLE)}
      {...markProps(item.id, mark)}
    >
      <span aria-hidden="true" className={cn("absolute inset-s-[-7px] top-1 size-3 rounded-full ring-4 ring-card", mark === "now" ? NOW_DOT : dotClass(item))} />
      {/* Editing controls share the time row, so the title keeps the full width on a phone. */}
      {(time || item.priority || controls || mark) && (
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          {time && (
            <span className="rounded-md border border-brand/20 bg-brand-subtle px-2 py-0.5 text-xs font-semibold text-brand-text tabular-nums">
              {time}
            </span>
          )}
          {mark && <MarkChip mark={mark} />}
          {item.priority && <Chip className={PRIORITY_CHIP[item.priority]}>{t(`priority.${item.priority}`)}</Chip>}
          {controls && <div className="-my-1.5 ms-auto -me-2 flex shrink-0 gap-1">{controls}</div>}
        </div>
      )}
      <h3 className="flex items-start gap-2 font-semibold wrap-anywhere">
        <Icon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
        {item.title}
      </h3>
      {item.description && <p className="mt-1 max-w-prose text-sm leading-relaxed wrap-anywhere text-foreground/80">{item.description}</p>}
      {places.length > 0 && (
        <div className="mt-2">
          {item.type === "meal" && places.length > 1 && <p className="text-xs font-medium text-muted-foreground">{t("options", { count: places.length })}</p>}
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {places.map((place) => {
              const label = (
                <>
                  {place.name}
                  {place.locality && <span className="text-muted-foreground">{` · ${place.locality}`}</span>}
                </>
              );

              return (
                <li key={place.id}>
                  {/* A meal's options open on the Restaurants page, with their notes, meals and links. */}
                  {item.type === "meal" && optionHref
                    ? (
                      <Link
                        className={`
                          touch-target relative block rounded-lg border border-border bg-background/60 px-2.5 py-1 text-sm outline-none
                          hover:border-brand/40 hover:bg-brand-subtle focus-visible:ring-2 focus-visible:ring-ring
                        `}
                        href={optionHref(item.id, place.id)}
                      >
                        {label}
                      </Link>
                    )
                    // Any other place with a location opens on the trip map.
                    : placeHref && place.coordinates
                      ? (
                        <Link
                          aria-label={t("map.showPlace", { name: place.name })}
                          className={`
                            touch-target relative inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 py-1
                            text-sm outline-none hover:border-brand/40 hover:bg-brand-subtle focus-visible:ring-2 focus-visible:ring-ring
                          `}
                          href={placeHref(place.id)}
                        >
                          <MapPinIcon aria-hidden="true" className="size-3.5 shrink-0 text-brand-text" />
                          <span>{label}</span>
                        </Link>
                      )
                      : <span className="block rounded-lg border border-border bg-background/60 px-2.5 py-1 text-sm">{label}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {notes.map((note) => (
        // The note's edit button lines up with the entry's own buttons, at the row's end.
        <div key={note.id} className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <p className="max-w-prose min-w-0 flex-1 wrap-anywhere">{note.text}</p>
          {onEditNote && <GuideEditButton className="-my-2 ms-auto -me-2" label={tNote("edit")} onClick={() => onEditNote(note.id)} />}
        </div>
      ))}
      {(item.location || item.googlePlaceId || item.links.length > 0) && (
        <div className="mt-1 flex flex-wrap gap-x-4">
          {(item.location || item.googlePlaceId) && (
            <ExternalLink href={mapsLinkFor({ googlePlaceId: item.googlePlaceId, query: item.location ?? item.title })}>
              {t("seeLocation")}
            </ExternalLink>
          )}
          {item.links.map((link) => <ExternalLink key={link.url} href={link.url}>{link.label || t("link")}</ExternalLink>)}
        </div>
      )}
      <PrivateDetails className="mt-2 max-w-prose" target={{ id: item.id, type: "item" }} />
    </li>
  );
}

/** A rental car's pick-up or drop-off, placed on the day's timeline among the items. */
function CarEntry({ event, mark }: { event: CarEvent, mark?: Mark }) {
  const t = useText("trips.trip.day.car");
  const { end, kind, place, rental } = event;
  const where = end.location ?? place?.name;
  const what = [rental.vehicle, rental.company].filter(Boolean).join(" · ");

  return (
    <li className={cn("relative ps-6 pb-6 last:pb-1", mark && MARKABLE)} {...markProps(`${rental.id}-${kind}`, mark)}>
      <span aria-hidden="true" className={cn("absolute inset-s-[-7px] top-1 size-3 rounded-full ring-4 ring-card", mark === "now" ? NOW_DOT : "bg-foreground/70")} />
      <div className="mb-1 flex flex-wrap items-center gap-1.5">
        {end.time && (
          <span className="rounded-md border border-brand/20 bg-brand-subtle px-2 py-0.5 text-xs font-semibold text-brand-text tabular-nums">
            {end.time}
          </span>
        )}
        {mark && <MarkChip mark={mark} />}
        <Chip className="bg-muted text-foreground">{t(kind)}</Chip>
      </div>
      <h3 className="flex items-start gap-2 font-semibold wrap-anywhere">
        <KeyRoundIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
        {t(`${kind}Title`, { what })}
      </h3>
      {where && <p className="mt-1 max-w-prose text-sm wrap-anywhere text-foreground/80">{where}</p>}
      {where && (
        <ExternalLink href={mapsLinkFor({ googlePlaceId: place?.googlePlaceId, mapsUrl: place?.mapsUrl, query: place?.address ?? where })}>
          {t("seeLocation")}
        </ExternalLink>
      )}
    </li>
  );
}

/** The id of a meal option's row on the Restaurants page (one row per meal slot and place). */
export const mealOptionAnchor = (itemId: string, placeId: string) => `meal-${itemId}-${placeId}`;

/**
 * How a faded entry looks: pale and without colour, so must-sees are the only coloured rows. It comes back
 * in full under the pointer or keyboard focus, so it stays readable and its controls stay usable.
 */
const FADED = "opacity-40 grayscale hover:opacity-100 hover:grayscale-0 focus-within:opacity-100 focus-within:grayscale-0";

/** Entries that "Highlight must-sees" fades: flexible and optional ones. */
const FADED_PRIORITIES = new Set(["flexible", "optional"]);

export function hasFadeableEntries(rows: DayTimelineRow[]): boolean {
  return rows.some((row) => row.row === "item" && row.item.priority && FADED_PRIORITIES.has(row.item.priority));
}

/**
 * The day's plan in order, on a spine: time badge, priority, title, places,
 * notes and links, with rental car pick-ups and drop-offs placed among them.
 * With `highlightMustSees`, flexible and optional entries fade so must-sees,
 * bookings and fixed steps stand out. `marks` flags what is on now and next
 * (today's timeline in Travel).
 */
export function DayTimeline({
  controlsFor, highlightMustSees = false, marks, onEditNote, rows,
}: {
  rows: DayTimelineRow[],
  highlightMustSees?: boolean,
  marks?: NowAndNext | null,
  /** Plan editors: buttons for an entry (edit, move), by its position among the day's entries. */
  controlsFor?: (itemId: string, index: number, count: number) => ReactNode,
  /** Plan editors: opens a note on an entry. */
  onEditNote?: (noteId: string) => void
}) {
  const itemIds = rows.flatMap((row) => (row.row === "item" ? [row.item.id] : []));
  const t = useText("trips.trip.day");
  const trip = useOptionalTripContext();
  const base = useTripBase(trip?.tripId ?? "");
  const optionHref: OptionHref | undefined = trip
    ? (itemId, placeId) => `${routes.pageUnder(base, trip.layout, "restaurants")}#${mealOptionAnchor(itemId, placeId)}`
    : undefined;
  const placeHref: PlaceHref | undefined = trip
    ? (placeId) => `${routes.pageUnder(base, trip.layout, "map")}?${new URLSearchParams({ place: placeId }).toString()}`
    : undefined;

  const markOf = (row: DayTimelineRow): Mark | undefined => {
    const key = timelineRowKey(row);

    if (marks?.now === key) {
      return "now";
    }

    return marks?.next === key ? "next" : undefined;
  };

  if (rows.length === 0) {
    return <p className="text-muted-foreground">{t("emptyTimeline")}</p>;
  }

  return (
    <ol className="ms-1.5 mt-1 border-s-2 border-timeline-spine">
      {rows.map((row) => (row.row === "item"
        ? (
          <TimelineEntry
            key={row.item.id}
            controls={controlsFor?.(row.item.id, itemIds.indexOf(row.item.id), itemIds.length)}
            dim={highlightMustSees && Boolean(row.item.priority && FADED_PRIORITIES.has(row.item.priority))}
            entry={row}
            mark={markOf(row)}
            optionHref={optionHref}
            placeHref={placeHref}
            onEditNote={onEditNote}
          />
        )
        : <CarEntry key={timelineRowKey(row)} event={row} mark={markOf(row)} />))}
    </ol>
  );
}

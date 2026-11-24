"use client";

import {
  BedDoubleIcon, CarFrontIcon, InfoIcon, MapPinIcon, PlaneIcon, StickyNoteIcon, TicketIcon, UtensilsIcon
} from "lucide-react";

import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { mapsLinkFor } from "../../../domain/maps-url";

import { Chip, ExternalLink } from "./day-parts";

import type { DayTimelineEntry } from "../../../domain/day-detail";
import type { TripItem } from "../../../schema/trip-document";
import type { LucideIcon } from "lucide-react";

const TYPE_ICONS: Record<TripItem["type"], LucideIcon> = {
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
function timeOf(item: DayTimelineEntry["item"]): string | null {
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

function TimelineEntry({ entry }: { entry: DayTimelineEntry }) {
  const t = useText("trips.trip.day");
  const { item, notes, places } = entry;
  const Icon = TYPE_ICONS[item.type];
  const time = timeOf(item);

  return (
    <li className="relative ps-6 pb-6 last:pb-1">
      <span aria-hidden="true" className={cn("absolute inset-s-[-7px] top-1 size-3 rounded-full ring-4 ring-card", dotClass(item))} />
      {(time || item.priority) && (
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          {time && (
            <span className="rounded-md border border-brand/20 bg-brand-subtle px-2 py-0.5 text-xs font-semibold text-brand-text tabular-nums">
              {time}
            </span>
          )}
          {item.priority && <Chip className={PRIORITY_CHIP[item.priority]}>{t(`priority.${item.priority}`)}</Chip>}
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
            {places.map((place) => (
              <li key={place.id} className="rounded-lg border border-border bg-background/60 px-2.5 py-1 text-sm">
                {place.name}
                {place.locality && <span className="text-muted-foreground">{` · ${place.locality}`}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {notes.map((note) => (
        <p key={note.id} className="mt-2 flex max-w-prose items-start gap-1.5 text-sm wrap-anywhere text-muted-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          {note.text}
        </p>
      ))}
      {(item.location || item.links.length > 0) && (
        <div className="mt-1 flex flex-wrap gap-x-4">
          {item.location && <ExternalLink href={mapsLinkFor({ query: item.location })}>{t("seeLocation")}</ExternalLink>}
          {item.links.map((link) => <ExternalLink key={link.url} href={link.url}>{link.label || t("link")}</ExternalLink>)}
        </div>
      )}
    </li>
  );
}

/** The day's plan in order, on a spine: time badge, priority, title, places, notes and links. */
export function DayTimeline({ timeline }: { timeline: DayTimelineEntry[] }) {
  const t = useText("trips.trip.day");

  if (timeline.length === 0) {
    return <p className="text-muted-foreground">{t("emptyTimeline")}</p>;
  }

  return (
    <ol className="ms-1.5 mt-1 border-s-2 border-timeline-spine">
      {timeline.map((entry) => <TimelineEntry key={entry.item.id} entry={entry} />)}
    </ol>
  );
}

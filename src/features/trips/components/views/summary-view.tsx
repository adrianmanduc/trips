"use client";

import {
  BedDoubleIcon, ClockIcon, LockIcon, MessageSquareTextIcon, PlusIcon, RouteIcon
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { privateDetailsFor } from "../../domain/edit/private-details";
import { NoteSheet, TripPrivateSheet } from "../edit/planning-sheets";
import { useCanEdit, useTripContext } from "../shell/trip-context";
import { useTripPage } from "../shell/use-trip-page";

import { DayNotes } from "./day/day-extras";
import { DayBadge } from "./day-badge";
import { GuideEditButton } from "./guides/guide-page";
import { PrivateDetails } from "./private-details";
import { TripHeader } from "./trip-header";
import { useDayLabel } from "./use-day-label";

import type { TripDay } from "../../domain/trip-days";

/** A day's rhythm in a word: its travel time, or else when it starts, labelled. */
type DayRhythm = { kind: "travel" | "start", value: string } | null;

function DayRow({ day, description, href, rhythm }: { day: TripDay, description?: string, href: string, rhythm: DayRhythm }) {
  const t = useText("trips.trip.day");
  const tSummary = useText("trips.trip.summary");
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
          {/* The day's description, cut with an ellipsis (five lines on phones, three from 640px); the day page shows it whole. */}
          {description && <span className="line-clamp-5 text-sm wrap-anywhere text-foreground/85 sm:line-clamp-3">{description}</span>}
          {/* Where the night is spent: beside the row from 480px, on its own line on narrower phones. */}
          {day.overnight && (
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground min-[480px]:hidden">
              <BedDoubleIcon aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">{day.overnight}</span>
            </span>
          )}
          {rhythm && (
            <span className="flex items-center gap-1.5 text-sm wrap-anywhere text-muted-foreground">
              {rhythm.kind === "travel"
                ? <RouteIcon aria-hidden="true" className="size-3.5 shrink-0" />
                : <ClockIcon aria-hidden="true" className="size-3.5 shrink-0" />}
              {tSummary(`rhythmLine.${rhythm.kind}`, { value: rhythm.value })}
            </span>
          )}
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
 * Trip-wide planning notes (preferences, decisions, open questions).
 * Share-link viewers see shareable notes only; Plan editors add and edit
 * them here.
 */
function PlanningNotes() {
  const t = useText("trips.trip.summary");
  const { model } = useTripContext();
  const canEdit = useCanEdit();
  // The note being edited: its id, null for a new one, undefined when none is open.
  const [editing, setEditing] = useState<string | null | undefined>(undefined);
  const notes = model.trip.planningNotes;

  if (notes.length === 0 && !canEdit) {
    return null;
  }

  return (
    <section aria-labelledby="summary-notes" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold" id="summary-notes">
        <MessageSquareTextIcon aria-hidden="true" className="size-4.5 text-muted-foreground" />
        {t("planningNotes")}
      </h2>
      {notes.length === 0 && <p className="text-sm text-muted-foreground">{t("planningNotesEmpty")}</p>}
      <DayNotes notes={notes} onEdit={canEdit ? (id) => setEditing(id) : undefined} />
      {editing !== undefined && <NoteSheet noteId={editing} sectionId={null} onClose={() => setEditing(undefined)} />}
    </section>
  );
}

/**
 * The trip-wide private details (travellers' documents, booking references,
 * prices, private notes), for viewers whose trip carries them: members and
 * Full trip viewers. Plan editors open them in their own sheet.
 */
function TripPrivateDetails() {
  const t = useText("trips.trip.summary");
  const tEdit = useText("trips.edit.planning");
  const tPrivate = useText("trips.edit.private");
  const { model } = useTripContext();
  const canEdit = useCanEdit();
  const [editing, setEditing] = useState(false);
  const trip = model.trip;

  if (!("sensitive" in trip)) {
    return null;
  }

  const count = privateDetailsFor(trip.sensitive, null).length;

  if (count === 0 && !canEdit) {
    return null;
  }

  return (
    <section aria-labelledby="summary-private" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
      <div className="flex items-center gap-2">
        <h2 className="flex min-w-0 flex-1 items-center gap-2 text-lg font-semibold" id="summary-private">
          <LockIcon aria-hidden="true" className="size-4.5 text-muted-foreground" />
          {t("privateDetails")}
        </h2>
        {canEdit && count > 0 && <GuideEditButton className="-my-2 -me-2" label={tEdit("editPrivate")} onClick={() => setEditing(true)} />}
      </div>
      {/* Who sees these (and the share-link levels) is for planners; viewers never see level names. */}
      {canEdit && <p className="-mt-1 text-sm text-muted-foreground">{tPrivate("hint")}</p>}
      {count > 0
        ? <PrivateDetails bare target={null} />
        : (
          <Button className="self-start" color="secondary" size="sm" variant="outline" onClick={() => setEditing(true)}>
            <PlusIcon aria-hidden="true" />
            {tPrivate("add")}
          </Button>
        )}
      {editing && <TripPrivateSheet onClose={() => setEditing(false)} />}
    </section>
  );
}

/**
 * The Summary: the trip at a glance, then every day as a row (colour and
 * number, date, title, description, travel time, where the night is spent; rows open the
 * day), then the trip-wide planning notes and private details. Same content
 * in both layouts.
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
                    description={section?.summary}
                    href={href(`days/${day.sectionId}`)}
                    rhythm={section?.travel
                      ? { kind: "travel", value: section.travel }
                      : section?.start ? { kind: "start", value: section.start } : null}
                  />
                );
              })}
            </ol>
          )}
      </section>
      <PlanningNotes />
      <TripPrivateDetails />
    </div>
  );
}

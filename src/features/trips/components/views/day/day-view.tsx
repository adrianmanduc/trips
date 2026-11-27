"use client";

import {
  BedDoubleIcon, CalendarX2Icon, CloudSunIcon, FootprintsIcon, LightbulbIcon, ListChecksIcon, ListOrderedIcon, MapPinnedIcon, MessageSquareTextIcon, PencilIcon,
  PlusIcon, RouteIcon, TicketIcon, UmbrellaIcon
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useText } from "@/hooks/use-text";

import { describeDayDetail, timelineRows } from "../../../domain/day-detail";
import { DaySheet } from "../../edit/day-sheets";
import { ItemSheet } from "../../edit/item-sheet";
import {
  BookingNoteSheet, BookingSheet, NoteSheet, TodoSheet
} from "../../edit/planning-sheets";
import { useCanEdit, useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { TodoList } from "../todo-list";

import { DayBar } from "./day-bar";
import {
  AddRowButton, DayBookings, DayIdeas, DayNotes, DayPlanB, DayWalks, DayWeather, hasWeather
} from "./day-extras";
import { DayGettingAround, hasGettingAround } from "./day-getting-around";
import { DayIntro } from "./day-intro";
import { DayMap, useDayMapFeatures } from "./day-map";
import { DayNowNextCard } from "./day-now-next-card";
import { DaySection } from "./day-parts";
import { DayStay } from "./day-stay";
import { DayTimelineSection } from "./day-timeline-section";
import { jumpToEntry, useNowAndNext } from "./use-now-next";

import type { DayDetail } from "../../../domain/day-detail";
import type { DaySheetKind } from "../../edit/day-sheets";
import type { TripLayout } from "../../shell/use-trip-page";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type SectionId = "timeline" | "map" | "stay" | "getting-around" | "bookings" | "todos" | "notes" | "ideas" | "plan-b" | "walks" | "weather";

type SectionSpec = { id: SectionId, icon: LucideIcon, title: string, aside?: string, body: ReactNode };

/** Sections that start open in Travel, where the moment's plan comes first (and the drive's directions); Plan opens everything. */
const TRAVEL_OPEN: readonly SectionId[] = ["timeline", "getting-around", "todos"];

function initiallyOpen(layout: TripLayout, ids: SectionId[]): Set<string> {
  return new Set(layout === "plan" ? ids : ids.filter((id) => TRAVEL_OPEN.includes(id)));
}

/** A record of the day being added (id null) or edited in its sheet. */
type RecordEditing = { kind: "item" | "booking" | "todo" | "note" | "booking-note", id: string | null };

type EditRecord = (kind: RecordEditing["kind"], id: string | null) => void;

/** The day's sections in page order, leaving out any with nothing to show. With `edit` (Plan editors) records get edit and add buttons. */
function useDaySections(detail: DayDetail, edit?: EditRecord): SectionSpec[] {
  const t = useText("trips.trip.day");
  const tTodo = useText("trips.edit.todo");
  const editAs = (kind: Parameters<EditRecord>[0]) => (edit ? (id: string | null) => edit(kind, id) : undefined);
  const { details } = detail.section;
  const bookingNote = "bookingNote" in detail.section ? detail.section.bookingNote : undefined;
  const openTodos = detail.todos.filter((todo) => todo.status !== "done").length;
  const mapFeatures = useDayMapFeatures(detail.section.id);
  const sections: (SectionSpec | false | undefined | null)[] = [
    {
      body: <DayTimelineSection detail={detail} onEditItem={editAs("item")} onEditNote={editAs("note")} />,
      icon: ListOrderedIcon,
      id: "timeline",
      title: t("sections.timeline"),
    },
    // Only a day that has something to draw: the section is absent, not empty.
    mapFeatures.markers.length > 0 && {
      aside: t("map.places", { count: mapFeatures.markers.length }),
      body: <DayMap features={mapFeatures} sectionId={detail.section.id} />,
      icon: MapPinnedIcon,
      id: "map",
      title: t("sections.map"),
    },
    detail.stay && {
      aside: detail.stay.name, body: <DayStay stay={detail.stay} />, icon: BedDoubleIcon, id: "stay", title: t("sections.stay"),
    },
    hasGettingAround(detail) && {
      aside: detail.drivingPlan?.estimatedTravel,
      body: <DayGettingAround detail={detail} />,
      icon: RouteIcon,
      id: "getting-around",
      title: t("sections.gettingAround"),
    },
    (detail.section.bookings.length > 0 || Boolean(bookingNote)) && {
      aside: detail.section.bookings.length > 0 ? t("count", { count: detail.section.bookings.length }) : undefined,
      body: <DayBookings section={detail.section} onEdit={editAs("booking")} onEditNote={edit ? () => edit("booking-note", null) : undefined} />,
      icon: TicketIcon,
      id: "bookings",
      title: t("sections.bookings"),
    },
    detail.todos.length > 0 && {
      aside: t("todosLeft", { count: openTodos }),
      body: (
        <div className="flex flex-col gap-2">
          <TodoList todos={detail.todos} onEdit={edit ? (id) => edit("todo", id) : undefined} />
          {edit && <AddRowButton onClick={() => edit("todo", null)}>{tTodo("add")}</AddRowButton>}
        </div>
      ),
      icon: ListChecksIcon,
      id: "todos",
      title: t("sections.todos"),
    },
    detail.notes.length > 0 && {
      body: <DayNotes notes={detail.notes} onEdit={editAs("note")} />, icon: MessageSquareTextIcon, id: "notes", title: t("sections.notes"),
    },
    details.optionalIdeas && details.optionalIdeas.length > 0 && {
      body: <DayIdeas ideas={details.optionalIdeas} />, icon: LightbulbIcon, id: "ideas", title: t("sections.ideas"),
    },
    details.planB && {
      aside: details.planB.trigger, body: <DayPlanB planB={details.planB} />, icon: UmbrellaIcon, id: "plan-b", title: t("sections.planB"),
    },
    details.walks && details.walks.length > 0 && {
      aside: t("count", { count: details.walks.length }), body: <DayWalks walks={details.walks} />, icon: FootprintsIcon, id: "walks", title: t("sections.walks"),
    },
    hasWeather(details.weather, detail.weatherPlaces) && {
      aside: detail.weatherPlaces.map((place) => place.name).join(", ") || undefined,
      body: <DayWeather places={detail.weatherPlaces} weather={details.weather} />,
      icon: CloudSunIcon,
      id: "weather",
      title: t("sections.weather"),
    },
  ];

  return sections.filter((section): section is SectionSpec => Boolean(section));
}

/** Day sections whose heading pencil edits the whole section, in its own sheet. */
const SECTION_SHEETS: Partial<Record<SectionId, DaySheetKind>> = {
  stay: "night",
  "getting-around": "getting-around",
  ideas: "ideas",
  "plan-b": "plan-b",
  walks: "walks",
  weather: "weather",
};

/** Sections an editor can add to a day that doesn't have them yet (tonight's hotel is the Hotel section). */
const ADDABLE: readonly DaySheetKind[] = ["night", "getting-around", "ideas", "plan-b", "walks", "weather"];

/** The page section each addable sheet fills. */
const sectionOfSheet = (kind: DaySheetKind): string => (kind === "night" ? "stay" : kind);

/** Plan editors: edit the day's overview, add a record to the day, or a section it doesn't have yet. */
function DayEditBar({
  missing, onAdd, onEdit,
}: {
  missing: readonly DaySheetKind[],
  onEdit: (kind: DaySheetKind) => void,
  onAdd: (kind: "item" | "booking" | "todo" | "note") => void
}) {
  const tItem = useText("trips.edit.item");
  const tRecords = useText("trips.edit.dayRecords");
  const t = useText("trips.edit.day");
  const tSections = useText("trips.trip.day.sections");
  const label: Record<DaySheetKind, string> = {
    "getting-around": tSections("gettingAround"),
    ideas: tSections("ideas"),
    night: tSections("stay"),
    overview: t("edit"),
    "plan-b": tSections("planB"),
    walks: tSections("walks"),
    weather: tSections("weather"),
  };

  return (
    <div className="-mt-1 flex flex-wrap items-center justify-end gap-2">
      <Button color="secondary" size="sm" variant="outline" onClick={() => onEdit("overview")}>
        <PencilIcon aria-hidden="true" />
        {t("edit")}
      </Button>
      {/* Two taps to add an entry from anywhere on the day: Add, then Timeline entry. */}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button color="secondary" size="sm" variant="outline" />}>
          <PlusIcon aria-hidden="true" />
          {t("addToDay")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => onAdd("item")}>{tItem("timelineEntry")}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAdd("todo")}>{tRecords("todo")}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAdd("note")}>{tRecords("note")}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAdd("booking")}>{tRecords("booking")}</DropdownMenuItem>
          {missing.map((kind) => <DropdownMenuItem key={kind} onClick={() => onEdit(kind)}>{label[kind]}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function DayNotFound() {
  const t = useText("trips.trip.day");
  const { layout, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);

  return (
    <div className="mx-auto mt-8 max-w-lg rounded-3xl border border-border bg-card px-6 py-14 text-center shadow-xs" role="alert">
      <span aria-hidden="true" className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <CalendarX2Icon className="size-6" strokeWidth={1.75} />
      </span>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight text-balance">{t("notFoundTitle")}</h1>
      <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-balance text-muted-foreground">{t("notFoundDescription")}</p>
      <div className="mt-8 flex justify-center">
        <Button href={href("")} size="lg">{t("backToSummary")}</Button>
      </div>
    </div>
  );
}

function DayContent({ detail, index }: { detail: DayDetail, index: number }) {
  const tEdit = useText("trips.edit.day");
  const { days, layout, model } = useTripContext();
  const canEdit = useCanEdit();
  const [recordEditing, setRecordEditing] = useState<RecordEditing | null>(null);
  const sections = useDaySections(detail, canEdit ? (kind, id) => setRecordEditing({ id, kind }) : undefined);
  const [editing, setEditing] = useState<DaySheetKind | null>(null);
  const missing = ADDABLE.filter((kind) => !sections.some((section) => section.id === sectionOfSheet(kind))
    && (kind !== "getting-around" || model.trip.rentsCar));
  const [open, setOpen] = useState(() => initiallyOpen(layout, sections.map((section) => section.id)));
  const day = days[index];
  const rows = timelineRows(detail);
  const marks = useNowAndNext(detail, rows);

  const setSectionOpen = (id: string, isOpen: boolean) => {
    setOpen((current) => {
      const next = new Set(current);

      if (isOpen) {
        next.add(id);
      } else {
        next.delete(id);
      }

      return next;
    });
  };

  const jump = (id: string) => {
    setSectionOpen(id, true);
    // After the section has opened, so it scrolls to its final position.
    requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      window.history.replaceState(null, "", `#${id}`);
    });
  };

  // The timeline may be folded: open it, then jump once the entry is on the page.
  const jumpToTimelineEntry = (key: string) => {
    setSectionOpen("timeline", true);
    requestAnimationFrame(() => jumpToEntry(key));
  };

  // A link from elsewhere (e.g. Trip To-dos → `#todos`) opens that section. After the first
  // paint, so the server-rendered and hydrated pages agree on which sections are open.
  useEffect(() => {
    const id = window.location.hash.slice(1);

    if (!sections.some((section) => section.id === id)) {
      return undefined;
    }

    const frame = requestAnimationFrame(() => jump(id));

    return () => cancelAnimationFrame(frame);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    // The bar is a direct child of the article so it stays pinned for the whole day.
    <article className="flex flex-col gap-4">
      <DayBar
        day={day}
        next={days[index + 1] ?? null}
        previous={days[index - 1] ?? null}
        sections={sections.map(({ icon, id, title }) => ({ icon, id, label: title }))}
        onJump={jump}
      />
      <DayNowNextCard marks={marks} rows={rows} onJump={jumpToTimelineEntry} />
      <DayIntro day={day} detail={detail} />
      {canEdit && (
        <DayEditBar
          missing={missing}
          onAdd={(kind) => setRecordEditing({ id: null, kind })}
          onEdit={setEditing}
        />
      )}
      {sections.map(({
        aside, body, icon, id, title
      }) => {
        const sheet = SECTION_SHEETS[id];

        return (
          <DaySection
            key={id}
            aside={open.has(id) ? undefined : aside}
            editLabel={tEdit("editSection", { section: title })}
            icon={icon}
            id={id}
            open={open.has(id)}
            title={title}
            onEdit={canEdit && sheet
              ? () => setEditing(sheet)
              : undefined}
            onOpenChange={(isOpen) => setSectionOpen(id, isOpen)}
          >
            {body}
          </DaySection>
        );
      })}
      {/* Mounted only while open, so each sheet starts from the latest trip. */}
      {editing && <DaySheet kind={editing} sectionId={detail.section.id} onClose={() => setEditing(null)} />}
      {recordEditing && <RecordEditor editing={recordEditing} sectionId={detail.section.id} onClose={() => setRecordEditing(null)} />}
    </article>
  );
}

/** The open sheet for one of the day's records. */
function RecordEditor({ editing, onClose, sectionId }: { editing: RecordEditing, sectionId: string, onClose: () => void }) {
  switch (editing.kind) {
    case "item": {
      return <ItemSheet itemId={editing.id} sectionId={sectionId} onClose={onClose} />;
    }
    case "booking": {
      return <BookingSheet bookingId={editing.id} sectionId={sectionId} onClose={onClose} />;
    }
    case "booking-note": {
      return <BookingNoteSheet sectionId={sectionId} onClose={onClose} />;
    }
    case "todo": {
      return <TodoSheet defaults={{ sectionId }} todoId={editing.id} onClose={onClose} />;
    }
    default: {
      return <NoteSheet noteId={editing.id} sectionId={sectionId} onClose={onClose} />;
    }
  }
}

/**
 * One day, modelled on the trip guide's day card: a pinned bar with quick
 * links to the day's sections, the day's introduction (date, theme, title,
 * description, rhythm, overnight), then the timeline first, the stay,
 * getting around, bookings, to-dos (`#todos`), notes and tips, optional
 * ideas, Plan B, walks and weather. Empty sections are left out. Every
 * section folds: Plan opens them all; Travel opens the timeline, getting
 * around (the drive's directions) and to-dos.
 */
export function DayView({ sectionId }: { sectionId: string }) {
  const { days, model } = useTripContext();
  const detail = describeDayDetail(model.trip, sectionId);
  const index = days.findIndex((day) => day.sectionId === sectionId);

  if (!detail || index === -1) {
    return <DayNotFound />;
  }

  return <DayContent detail={detail} index={index} />;
}

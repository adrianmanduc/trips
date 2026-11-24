"use client";

import { useState } from "react";

import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { sectionUpdate } from "../../domain/edit/day-changes";
import { diffFields } from "../../domain/edit/diff-fields";
import {
  bookingChanges, bookingProblem, bookingValuesOf, categoryChanges, categoryProblem, categoryValuesOf, noteChanges, noteProblem, noteValuesOf,
  resourceChanges, resourceKindFor, resourceProblem, resourceValuesOf, todoChanges, todoProblem, todoValuesOf
} from "../../domain/edit/planning-changes";
import { noteKindSchema } from "../../schema/trip-document";
import { useTripContext } from "../shell/trip-context";
import { NOTE_STYLE } from "../views/day/day-extras";
import { useDayLabel } from "../views/use-day-label";

import { DeleteRecordDialog } from "./delete-record-dialog";
import {
  DateInputField, SelectField, SwitchRow, TextField
} from "./fields";
import { useBookingStatusOptions } from "./hotel-sheet";
import { RecordSheet } from "./record-sheet";
import { useRecordVersion } from "./use-save-trip-changes";

import type { NoteValues, ResourceValues, TodoValues } from "../../domain/edit/planning-changes";
import type { TripChange } from "../../schema/trip-changes";
import type {
  TripBookingItem, TripNote, TripResource, TripSection, TripTodo, TripTodoCategory
} from "../../schema/trip-document";

type DeleteCopy = { title: string, description: string, confirmLabel: string };

/** Delete with a confirmation, for a sheet whose record exists. */
function useDelete(entity: TripChange["entity"], id: string, onDeleted: () => void, copy: DeleteCopy) {
  const [open, setOpen] = useState(false);

  return {
    ask: () => setOpen(true),
    dialog: (
      <DeleteRecordDialog
        confirmLabel={copy.confirmLabel}
        description={copy.description}
        entity={entity}
        id={id}
        open={open}
        title={copy.title}
        onDeleted={onDeleted}
        onOpenChange={setOpen}
      />
    ),
  };
}

/** Day options labelled "Day 3 · Title", with a "none" choice left to the field. */
function useDayOptions() {
  const tDay = useText("trips.trip.day");
  const { days } = useTripContext();
  const labelOf = useDayLabel();

  return days.map((day) => ({
    label: [day.dayNumber === null ? null : tDay("number", { number: day.dayNumber }), labelOf(day).title].filter(Boolean).join(" · "),
    value: day.sectionId,
  }));
}

function useSections(): TripSection[] {
  return useTripContext().model.trip.sections as TripSection[];
}

/** Adds or edits one of a day's bookings: name, status, and the private detail line and link. */
export function BookingSheet({ bookingId, onClose, sectionId }: { sectionId: string, bookingId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.booking");
  const { tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const statusOptions = useBookingStatusOptions();
  const [newId] = useState(() => crypto.randomUUID());
  const section = useSections().find((candidate) => candidate.id === sectionId);
  const booking: TripBookingItem | null = section?.bookings.find((candidate) => candidate.id === bookingId) ?? null;
  const id = booking?.id ?? newId;
  const remove = useDelete("bookingItem", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.booking.${booking ? id : `new.${sectionId}`}`}
        initial={bookingValuesOf(booking)}
        missing={bookingId !== null && !booking}
        privateTarget={{ id, type: "bookingItem" }}
        title={booking ? t("editTitle") : t("addTitle")}
        toChanges={(values) => bookingChanges({
          booking, dayBookingIds: (section?.bookings ?? []).map((candidate) => candidate.id), id, sectionId, values, version: versionOf(id),
        })}
        validate={bookingProblem}
        wholeTrip={!booking}
        onClose={onClose}
        onDelete={booking ? remove.ask : undefined}
      >
        {({ set, showErrors, values }) => {
          const problem = showErrors ? bookingProblem(values) : null;

          return (
            <>
              <TextField
                error={problem === "nameRequired" ? t("nameRequired") : undefined}
                hint={t("nameHint")}
                label={t("name")}
                value={values.name}
                onChange={(value) => set("name", value)}
              />
              <SelectField
                label={t("status")}
                options={statusOptions}
                value={values.status}
                onChange={(value) => set("status", value as typeof values.status)}
              />
              <TextField multiline hint={t("detailHint")} label={t("detail")} value={values.detail} onChange={(value) => set("detail", value)} />
              <TextField
                error={problem === "linkInvalid" ? t("linkInvalid") : undefined}
                inputMode="url"
                label={t("link")}
                placeholder="https://"
                value={values.link}
                onChange={(value) => set("link", value)}
              />
            </>
          );
        }}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

/** The day's private booking note, shown at the top of its Bookings. */
export function BookingNoteSheet({ onClose, sectionId }: { sectionId: string, onClose: () => void }) {
  const t = useText("trips.edit.booking");
  const { tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const section = useSections().find((candidate) => candidate.id === sectionId);
  const initial = { bookingNote: section?.bookingNote ?? "" };

  return (
    <RecordSheet
      draftKey={`${tripId}.day.${sectionId}.booking-note`}
      initial={initial}
      title={t("noteTitle")}
      toChanges={(values) => sectionUpdate(sectionId, diffFields(initial, values), versionOf(sectionId))}
      onClose={onClose}
    >
      {({ set, values }) => (
        <TextField
          multiline
          hint={t("noteHint")}
          label={t("note")}
          rows={5}
          value={values.bookingNote}
          onChange={(value) => set("bookingNote", value)}
        />
      )}
    </RecordSheet>
  );
}

type NoteSheetProps = {
  /** The day the note is on; null for a trip-wide planning note. */
  sectionId: string | null,
  noteId: string | null,
  /** A new note about this timeline entry. */
  itemId?: string,
  onClose: () => void
};

/** Adds or edits a note: on a day (optionally about one of its entries), or trip-wide. */
export function NoteSheet({
  itemId, noteId, onClose, sectionId,
}: NoteSheetProps) {
  const t = useText("trips.edit.note");
  const tDay = useText("trips.trip.day");
  const { model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const [newId] = useState(() => crypto.randomUUID());
  const sections = useSections();
  const section = sectionId ? sections.find((candidate) => candidate.id === sectionId) : undefined;
  const notes: TripNote[] = section ? section.notes : (model.trip.planningNotes as TripNote[]);
  const note = notes.find((candidate) => candidate.id === noteId) ?? null;
  const id = note?.id ?? newId;
  const remove = useDelete("note", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.note.${note ? id : `new.${sectionId ?? "trip"}.${itemId ?? ""}`}`}
        initial={noteValuesOf(note, itemId)}
        missing={noteId !== null && !note}
        title={note ? t("editTitle") : t("addTitle")}
        toChanges={(values) => noteChanges({
          id, note, sectionId, sortOrder: notes.length, values, version: versionOf(id),
        })}
        validate={noteProblem}
        onClose={onClose}
        onDelete={note ? remove.ask : undefined}
      >
        {({ set, showErrors, values }) => (
          <>
            <TextField
              multiline
              error={showErrors && noteProblem(values) ? t("textRequired") : undefined}
              label={t("text")}
              rows={4}
              value={values.text}
              onChange={(value) => set("text", value)}
            />
            <SelectField
              label={t("kind")}
              options={noteKindSchema.options.map((kind) => ({
                label: tDay(`noteKind.${kind}`),
                // The note's own colours, so the choice previews how it will look.
                leading: <span aria-hidden="true" className={cn("h-3.5 w-5 shrink-0 rounded-[5px] border-2", NOTE_STYLE[kind])} />,
                value: kind,
              }))}
              value={values.kind}
              onChange={(value) => set("kind", value as NoteValues["kind"])}
            />
            {section && section.items.length > 0 && (
              <SelectField
                hint={t("aboutHint")}
                label={t("about")}
                noneLabel={t("theDay")}
                options={section.items.map((item) => ({ label: [item.timeLabel, item.title].filter(Boolean).join(" · "), value: item.id }))}
                value={values.itemId}
                onChange={(value) => set("itemId", value)}
              />
            )}
            <SwitchRow
              checked={values.shareable}
              description={t("shareableHint")}
              label={t("shareable")}
              onChange={(checked) => set("shareable", checked)}
            />
          </>
        )}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

type TodoSheetProps = {
  todoId: string | null,
  /** A new to-do starts on this day, or in this category. */
  defaults?: { sectionId?: string, categoryId?: string },
  onClose: () => void
};

/** Adds or edits a to-do: one record whether it's opened from its day or from Trip To-dos. */
export function TodoSheet({ defaults, onClose, todoId }: TodoSheetProps) {
  const t = useText("trips.edit.todo");
  const { model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const dayOptions = useDayOptions();
  const [newId] = useState(() => crypto.randomUUID());
  const todos = model.trip.todos as TripTodo[];
  const todo = todos.find((candidate) => candidate.id === todoId) ?? null;
  const id = todo?.id ?? newId;
  const remove = useDelete("todo", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.todo.${todo ? id : `new.${defaults?.sectionId ?? defaults?.categoryId ?? "trip"}`}`}
        initial={todoValuesOf(todo, defaults)}
        missing={todoId !== null && !todo}
        title={todo ? t("editTitle") : t("addTitle")}
        toChanges={(values) => todoChanges({
          id, sortOrder: todos.length, todo, values, version: versionOf(id),
        })}
        validate={todoProblem}
        onClose={onClose}
        onDelete={todo ? remove.ask : undefined}
      >
        {({ set, showErrors, values }) => {
          const text = (key: keyof Omit<TodoValues, "shareable">) => ({ onChange: (value: string) => set(key, value), value: values[key] });

          return (
            <>
              <TextField error={showErrors && todoProblem(values) ? t("titleRequired") : undefined} label={t("title")} {...text("title")} />
              <TextField multiline label={t("details")} rows={2} {...text("details")} />
              <DateInputField label={t("dueDate")} {...text("dueDate")} />
              <SelectField hint={t("dayHint")} label={t("day")} noneLabel={t("tripWide")} options={dayOptions} {...text("sectionId")} />
              <SelectField
                label={t("category")}
                noneLabel={t("noCategory")}
                options={model.trip.todoCategories.map((category) => ({ label: category.title, value: category.id }))}
                {...text("categoryId")}
              />
              <SwitchRow checked={values.shareable} description={t("shareableHint")} label={t("shareable")} onChange={(checked) => set("shareable", checked)} />
            </>
          );
        }}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

/** Adds or edits a to-do category: title, subtitle and whether it's urgent. */
export function CategorySheet({ categoryId, onClose }: { categoryId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.category");
  const { model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const [newId] = useState(() => crypto.randomUUID());
  const categories = model.trip.todoCategories as TripTodoCategory[];
  const category = categories.find((candidate) => candidate.id === categoryId) ?? null;
  const id = category?.id ?? newId;
  const remove = useDelete("todoCategory", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.category.${category ? id : "new"}`}
        initial={categoryValuesOf(category)}
        missing={categoryId !== null && !category}
        title={category ? t("editTitle") : t("addTitle")}
        toChanges={(values) => categoryChanges({
          category, categoryIds: categories.map((candidate) => candidate.id), id, values, version: versionOf(id),
        })}
        validate={categoryProblem}
        wholeTrip={!category}
        onClose={onClose}
        onDelete={category ? remove.ask : undefined}
      >
        {({ set, showErrors, values }) => (
          <>
            <TextField
              error={showErrors && categoryProblem(values) ? t("titleRequired") : undefined}
              hint={t("titleHint")}
              label={t("title")}
              value={values.title}
              onChange={(value) => set("title", value)}
            />
            <TextField label={t("subtitle")} value={values.subtitle} onChange={(value) => set("subtitle", value)} />
            <SwitchRow checked={values.urgent} description={t("urgentHint")} label={t("urgent")} onChange={(checked) => set("urgent", checked)} />
          </>
        )}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

/** The trip-wide private details (not tied to a day or record), e.g. travellers' documents. */
export function TripPrivateSheet({ onClose }: { onClose: () => void }) {
  const t = useText("trips.edit.planning");
  const tPrivate = useText("trips.edit.private");
  const { tripId } = useTripContext();

  return (
    <RecordSheet
      privateOnly
      description={tPrivate("hint")}
      draftKey={`${tripId}.private.trip`}
      initial={{}}
      privateTarget={null}
      title={t("privateTitle")}
      toChanges={() => []}
      onClose={onClose}
    >
      {() => null}
    </RecordSheet>
  );
}

/** Adds or edits a resource: a document or link (https), its kind, and whether share links show it. */
export function ResourceSheet({ onClose, resourceId }: { resourceId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.resource");
  const { model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const [newId] = useState(() => crypto.randomUUID());
  const resources: TripResource[] = "resources" in model.trip ? model.trip.resources : [];
  const resource = resources.find((candidate) => candidate.id === resourceId) ?? null;
  const id = resource?.id ?? newId;
  const remove = useDelete("resource", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.resource.${resource ? id : "new"}`}
        initial={resourceValuesOf(resource)}
        missing={resourceId !== null && !resource}
        title={resource ? t("editTitle") : t("addTitle")}
        toChanges={(values) => resourceChanges({
          id, resource, resourceIds: resources.map((candidate) => candidate.id), values, version: versionOf(id),
        })}
        validate={resourceProblem}
        wholeTrip={!resource}
        onClose={onClose}
        onDelete={resource ? remove.ask : undefined}
      >
        {({ set, showErrors, values }) => {
          const problem = showErrors ? resourceProblem(values) : null;

          return (
            <>
              <TextField
                error={problem === "titleRequired" ? t("titleRequired") : undefined}
                label={t("title")}
                value={values.title}
                onChange={(value) => set("title", value)}
              />
              <TextField
                error={problem === "urlInvalid" ? t("urlInvalid") : undefined}
                hint={t("urlHint")}
                inputMode="url"
                label={t("url")}
                placeholder="https://"
                value={values.url}
                onChange={(value) => {
                  set("url", value);
                  // A Drive address makes it a Drive resource until the kind is picked by hand.
                  if (values.kind === resourceKindFor(values.url)) {
                    set("kind", resourceKindFor(value));
                  }
                }}
              />
              <SelectField
                label={t("kind")}
                options={(["link", "google_drive"] as const).map((kind) => ({ label: t(`kinds.${kind}`), value: kind }))}
                value={values.kind}
                onChange={(value) => set("kind", value as ResourceValues["kind"])}
              />
              <TextField multiline label={t("description")} rows={2} value={values.description} onChange={(value) => set("description", value)} />
              <SwitchRow checked={values.shareable} description={t("shareableHint")} label={t("shareable")} onChange={(checked) => set("shareable", checked)} />
            </>
          );
        }}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

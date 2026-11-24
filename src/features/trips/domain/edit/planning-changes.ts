import { isHttpUrl, recordChange } from "./record-changes";

import type { TripChange } from "../../schema/trip-changes";
import type {
  TripBookingItem, TripNote, TripResource, TripTodo, TripTodoCategory
} from "../../schema/trip-document";

/**
 * Form values and change builders for a day's bookings, notes (day, entry
 * and trip-wide), to-dos and their categories, and resources. Lists whose
 * order is unique in the database (bookings, categories, resources) are
 * renumbered when something is added or moved, at the trip's revision.
 */

/** Every id in `ids` gets its index as sort order (deletes leave gaps; the order is checked when the set ends). */
export function renumberChanges(entity: TripChange["entity"], ids: string[]): TripChange[] {
  return ids.map((id, index) => ({
    entity, fields: { sortOrder: index }, id, op: "update",
  }) as TripChange);
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

export type BookingValues = { name: string, status: TripBookingItem["status"], detail: string, link: string };

export function bookingValuesOf(booking: TripBookingItem | null): BookingValues {
  return {
    detail: booking?.detail ?? "", link: booking?.link ?? "", name: booking?.name ?? "", status: booking?.status ?? "pending",
  };
}

export function bookingProblem(values: BookingValues): "nameRequired" | "linkInvalid" | null {
  if (!values.name.trim()) {
    return "nameRequired";
  }

  return values.link.trim() && !isHttpUrl(values.link) ? "linkInvalid" : null;
}

/** Creates a booking at the end of the day (renumbering the day's bookings), or updates one. */
export function bookingChanges({
  booking, dayBookingIds, id, sectionId, values, version,
}: { booking: TripBookingItem | null, id: string, sectionId: string, dayBookingIds: string[], values: BookingValues, version?: number }): TripChange[] {
  if (!booking) {
    return [
      ...renumberChanges("bookingItem", dayBookingIds),
      ...recordChange({
        after: { ...values, sectionId }, before: null, entity: "bookingItem", id, sortOrder: dayBookingIds.length,
      }),
    ];
  }

  return recordChange({
    after: values, before: bookingValuesOf(booking), entity: "bookingItem", id, version,
  });
}

// ---------------------------------------------------------------------------
// Notes
// ---------------------------------------------------------------------------

export type NoteValues = {
  kind: TripNote["kind"],
  text: string,
  shareable: boolean,
  /** The entry it's about ("" for the day itself); day notes only. */
  itemId: string
};

export function noteValuesOf(note: TripNote | null, itemId = ""): NoteValues {
  return {
    itemId: note?.itemId ?? itemId, kind: note?.kind ?? "note", shareable: note ? note.visibility === "shareable" : false, text: note?.text ?? "",
  };
}

export function noteProblem(values: NoteValues): "textRequired" | null {
  return values.text.trim() ? null : "textRequired";
}

function noteFields({ itemId, kind, shareable, text }: NoteValues) {
  return {
    itemId, kind, text, visibility: shareable ? "shareable" : "private",
  };
}

/** Creates or updates a note; `sectionId` null makes it a trip-wide planning note. */
export function noteChanges({
  id, note, sectionId, sortOrder, values, version,
}: { note: TripNote | null, id: string, sectionId: string | null, sortOrder: number, values: NoteValues, version?: number }): TripChange[] {
  const after = sectionId ? noteFields(values) : { ...noteFields(values), itemId: "" };

  return recordChange({
    after: note ? after : { ...after, ...(sectionId ? { sectionId } : {}) },
    before: note ? noteFields(noteValuesOf(note)) : null,
    entity: "note",
    id,
    sortOrder,
    version,
  });
}

// ---------------------------------------------------------------------------
// To-dos and categories
// ---------------------------------------------------------------------------

export type TodoValues = {
  title: string,
  details: string,
  dueDate: string,
  /** The day it belongs to; "" for a trip-wide task. */
  sectionId: string,
  categoryId: string,
  shareable: boolean
};

export function todoValuesOf(todo: TripTodo | null, defaults: { sectionId?: string, categoryId?: string } = {}): TodoValues {
  return {
    categoryId: todo?.categoryId ?? defaults.categoryId ?? "",
    details: todo?.details ?? "",
    dueDate: todo?.dueDate ?? "",
    sectionId: todo?.sectionId ?? defaults.sectionId ?? "",
    shareable: todo ? todo.visibility === "shareable" : false,
    title: todo?.title ?? "",
  };
}

export function todoProblem(values: TodoValues): "titleRequired" | null {
  return values.title.trim() ? null : "titleRequired";
}

function todoFields({ shareable, ...rest }: TodoValues) {
  return { ...rest, visibility: shareable ? "shareable" : "private" };
}

export function todoChanges({
  id, sortOrder, todo, values, version,
}: { todo: TripTodo | null, id: string, sortOrder: number, values: TodoValues, version?: number }): TripChange[] {
  return recordChange({
    after: todoFields(values), before: todo ? todoFields(todoValuesOf(todo)) : null, entity: "todo", id, sortOrder, version,
  });
}

export type CategoryValues = { title: string, subtitle: string, urgent: boolean };

export function categoryValuesOf(category: TripTodoCategory | null): CategoryValues {
  return { subtitle: category?.subtitle ?? "", title: category?.title ?? "", urgent: category?.urgent ?? false };
}

export function categoryProblem(values: CategoryValues): "titleRequired" | null {
  return values.title.trim() ? null : "titleRequired";
}

/** Creates a category at the end (renumbering the others), or updates one. */
export function categoryChanges({
  category, categoryIds, id, values, version,
}: { category: TripTodoCategory | null, id: string, categoryIds: string[], values: CategoryValues, version?: number }): TripChange[] {
  if (!category) {
    return [
      ...renumberChanges("todoCategory", categoryIds),
      ...recordChange({
        after: values, before: null, entity: "todoCategory", id, sortOrder: categoryIds.length,
      }),
    ];
  }

  return recordChange({
    after: values, before: categoryValuesOf(category), entity: "todoCategory", id, version,
  });
}

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------

export type ResourceValues = {
  title: string,
  url: string,
  kind: TripResource["kind"],
  description: string,
  shareable: boolean
};

export function resourceValuesOf(resource: TripResource | null): ResourceValues {
  return {
    description: resource?.description ?? "",
    kind: resource?.kind ?? "link",
    shareable: resource ? resource.visibility === "shareable" : false,
    title: resource?.title ?? "",
    url: resource?.url ?? "",
  };
}

export function resourceProblem(values: ResourceValues): "titleRequired" | "urlInvalid" | null {
  if (!values.title.trim()) {
    return "titleRequired";
  }

  return /^https:\/\/\S+$/.test(values.url.trim()) ? null : "urlInvalid";
}

function resourceFields({ shareable, ...rest }: ResourceValues) {
  return { ...rest, visibility: shareable ? "shareable" : "private" };
}

/** A Google Drive address is a Drive resource; anything else a plain link. */
export function resourceKindFor(url: string): TripResource["kind"] {
  return /^https:\/\/(drive|docs)\.google\.com\//.test(url.trim()) ? "google_drive" : "link";
}

/** Creates a resource at the end (renumbering the others), or updates one. */
export function resourceChanges({
  id, resource, resourceIds, values, version,
}: { resource: TripResource | null, id: string, resourceIds: string[], values: ResourceValues, version?: number }): TripChange[] {
  if (!resource) {
    return [
      ...renumberChanges("resource", resourceIds),
      ...recordChange({
        after: resourceFields(values), before: null, entity: "resource", id, sortOrder: resourceIds.length,
      }),
    ];
  }

  return recordChange({
    after: resourceFields(values), before: resourceFields(resourceValuesOf(resource)), entity: "resource", id, version,
  });
}

import type {
  TripAccommodation,
  TripBookingItem,
  TripCarRental,
  TripDocument,
  TripNote,
  TripSection,
  TripTodo,
  TripTodoCategory,
} from "../schema/trip-document";
import type { Permission } from "@/features/access/permissions";

/**
 * The shareable tier of a trip, as Highlights viewers receive it. Its own
 * type, built field by field, so private content (prices, booking references
 * and detail lines, reservation links, booking notes, personal details,
 * private notes and to-dos, resources) cannot reach it by accident: adding a
 * private field to the document does not add it here.
 */
export type SharedAccommodation = Pick<
  TripAccommodation,
  "id" | "name" | "area" | "address" | "placeId" | "checkIn" | "checkOut" | "checkInWindow" | "checkOutWindow" | "links"
>;
/** No status, notes or reservation link: those are for members and Full trip viewers. */
export type SharedCarRental = Pick<TripCarRental, "id" | "company" | "vehicle" | "pickUp" | "dropOff" | "links">;
export type SharedBookingItem = Pick<TripBookingItem, "id" | "name" | "status">;
export type SharedNote = Pick<TripNote, "id" | "kind" | "text" | "itemId">;
export type SharedTodo = Pick<TripTodo, "id" | "title" | "details" | "status" | "dueDate" | "sectionId" | "categoryId">;
export type SharedSection = Omit<TripSection, "bookingNote" | "bookings" | "notes"> & {
  bookings: SharedBookingItem[],
  notes: SharedNote[]
};

/** No resources: in v1 they are for workspace members and Full trip viewers only. */
export type SharedTripView = Pick<
  TripDocument,
  "schemaVersion" | "id" | "slug" | "title" | "status" | "summary" | "travelWindow" | "countries" | "rentsCar" | "timeZone"
  | "places" | "drivingPlans"
> & {
  planningNotes: SharedNote[],
  sections: SharedSection[],
  accommodations: SharedAccommodation[],
  carRentals: SharedCarRental[],
  todoCategories: TripTodoCategory[],
  todos: SharedTodo[]
};

/**
 * What a share-link viewer receives. `content` says how much of the trip it
 * holds without naming an access level, so no level name reaches a page.
 */
export type ProjectedTrip =
  | { content: "complete", trip: TripDocument }
  | { content: "shareable", trip: SharedTripView };

function pick<T extends object, K extends keyof T>(value: T, keys: readonly K[]): Pick<T, K> {
  const result = {} as Pick<T, K>;

  for (const key of keys) {
    if (value[key] !== undefined) {
      result[key] = value[key];
    }
  }

  return result;
}

const isShareable = (record: { visibility: "shareable" | "private" }) => record.visibility === "shareable";

const NOTE_FIELDS = ["id", "kind", "text", "itemId"] as const;

/** The shareable tier of a trip. */
export function projectShareable(trip: TripDocument): SharedTripView {
  const todos = trip.todos.filter(isShareable);
  const usedCategories = new Set(todos.map((todo) => todo.categoryId));

  return {
    ...pick(trip, [
      "schemaVersion", "id", "slug", "title", "status", "summary", "travelWindow", "countries", "rentsCar", "timeZone",
    ]),
    accommodations: trip.accommodations.map((stay) => pick(stay, [
      "id", "name", "area", "address", "placeId", "checkIn", "checkOut", "checkInWindow", "checkOutWindow", "links",
    ])),
    carRentals: trip.carRentals.map((rental) => pick(rental, ["id", "company", "vehicle", "pickUp", "dropOff", "links"])),
    drivingPlans: trip.drivingPlans,
    places: trip.places,
    planningNotes: trip.planningNotes.filter(isShareable).map((note) => pick(note, NOTE_FIELDS)),
    sections: trip.sections.map((section) => {
      const { bookingNote: _bookingNote, bookings, notes, ...rest } = section;

      return {
        ...rest,
        bookings: bookings.map((booking) => pick(booking, ["id", "name", "status"])),
        notes: notes.filter(isShareable).map((note) => pick(note, NOTE_FIELDS)),
      };
    }),
    // No empty headings that hint at hidden tasks.
    todoCategories: trip.todoCategories.filter((category) => usedCategories.has(category.id)),
    todos: todos.map((todo) => pick(todo, ["id", "title", "details", "status", "dueDate", "sectionId", "categoryId"])),
  };
}

/**
 * Builds what a share-link viewer may see: the whole trip with
 * `trip.viewPrivate`, otherwise the shareable projection. Operational data
 * (share links, revisions, completion attribution) is never part of a
 * TripDocument, so it cannot reach either.
 */
export function projectTrip(trip: TripDocument, permissions: ReadonlySet<Permission>): ProjectedTrip {
  return permissions.has("trip.viewPrivate")
    ? { content: "complete", trip }
    : { content: "shareable", trip: projectShareable(trip) };
}

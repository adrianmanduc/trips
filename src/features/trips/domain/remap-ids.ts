import type { TripDocument } from "../schema/trip-document";

export class UnresolvedReferenceError extends Error {
  constructor(public readonly path: string) {
    super(`Unresolved reference at ${path}`);
    this.name = "UnresolvedReferenceError";
  }
}

export type RemapResult = {
  document: TripDocument,
  /** Old id → new id, for every record including the trip itself. */
  idMap: ReadonlyMap<string, string>
};

const defaultNewId = () => globalThis.crypto.randomUUID();

/** Every record id in the document, the trip's own id first. */
export function collectTripIds(document: TripDocument): string[] {
  return [
    document.id,
    ...document.sections.flatMap((section) => [
      section.id,
      ...section.items.map((item) => item.id),
      ...section.bookings.map((booking) => booking.id),
      ...section.notes.map((note) => note.id),
    ]),
    ...document.planningNotes.map((note) => note.id),
    ...document.places.map((place) => place.id),
    ...document.accommodations.map((stay) => stay.id),
    ...document.drivingPlans.flatMap((plan) => [plan.id, ...plan.stops.map((stop) => stop.id)]),
    ...document.carRentals.map((rental) => rental.id),
    ...document.todoCategories.map((category) => category.id),
    ...document.todos.map((todo) => todo.id),
    ...document.resources.map((resource) => resource.id),
    ...document.sensitive.map((detail) => detail.id),
  ];
}

/**
 * Gives the trip and every record a new id and rewrites every reference
 * through the same old → new map, so records that shared a reference (three
 * days pointing at one stay) still share it, now pointing at the copy.
 * Used by import and duplicate. Throws `UnresolvedReferenceError` if any
 * reference does not point at a record of this document.
 */
export function remapTripIds(document: TripDocument, newId: () => string = defaultNewId): RemapResult {
  const idMap = new Map<string, string>();

  for (const oldId of collectTripIds(document)) {
    idMap.set(oldId, newId());
  }

  const to = (oldId: string, path: string): string => {
    const mapped = idMap.get(oldId);

    if (!mapped) {
      throw new UnresolvedReferenceError(path);
    }

    return mapped;
  };

  const toOptional = (oldId: string | undefined, path: string) =>
    (oldId === undefined ? undefined : to(oldId, path));

  const remapped: TripDocument = {
    ...document,
    accommodations: document.accommodations.map((stay, a) => ({
      ...stay,
      id: to(stay.id, `accommodations[${a}].id`),
      placeId: toOptional(stay.placeId, `accommodations[${a}].placeId`),
    })),
    carRentals: document.carRentals.map((rental, r) => ({
      ...rental,
      dropOff: { ...rental.dropOff, placeId: toOptional(rental.dropOff.placeId, `carRentals[${r}].dropOff.placeId`) },
      id: to(rental.id, `carRentals[${r}].id`),
      pickUp: { ...rental.pickUp, placeId: toOptional(rental.pickUp.placeId, `carRentals[${r}].pickUp.placeId`) },
    })),
    drivingPlans: document.drivingPlans.map((plan, d) => ({
      ...plan,
      destination: plan.destination && {
        ...plan.destination,
        placeId: toOptional(plan.destination.placeId, `drivingPlans[${d}].destination.placeId`),
      },
      id: to(plan.id, `drivingPlans[${d}].id`),
      origin: plan.origin && {
        ...plan.origin,
        placeId: toOptional(plan.origin.placeId, `drivingPlans[${d}].origin.placeId`),
      },
      stops: plan.stops.map((stop, s) => ({
        ...stop,
        id: to(stop.id, `drivingPlans[${d}].stops[${s}].id`),
        placeId: toOptional(stop.placeId, `drivingPlans[${d}].stops[${s}].placeId`),
      })),
    })),
    id: to(document.id, "id"),
    places: document.places.map((place, p) => ({ ...place, id: to(place.id, `places[${p}].id`) })),
    planningNotes: document.planningNotes.map((note, n) => ({
      ...note,
      id: to(note.id, `planningNotes[${n}].id`),
      itemId: toOptional(note.itemId, `planningNotes[${n}].itemId`),
    })),
    resources: document.resources.map((resource, r) => ({ ...resource, id: to(resource.id, `resources[${r}].id`) })),
    sections: document.sections.map((section, s) => ({
      ...section,
      accommodationId: toOptional(section.accommodationId, `sections[${s}].accommodationId`),
      bookings: section.bookings.map((booking, b) => ({ ...booking, id: to(booking.id, `sections[${s}].bookings[${b}].id`) })),
      drivingPlanId: toOptional(section.drivingPlanId, `sections[${s}].drivingPlanId`),
      id: to(section.id, `sections[${s}].id`),
      items: section.items.map((item, i) => ({
        ...item,
        accommodationId: toOptional(item.accommodationId, `sections[${s}].items[${i}].accommodationId`),
        drivingPlanId: toOptional(item.drivingPlanId, `sections[${s}].items[${i}].drivingPlanId`),
        id: to(item.id, `sections[${s}].items[${i}].id`),
        placeIds: item.placeIds.map((placeId, p) => to(placeId, `sections[${s}].items[${i}].placeIds[${p}]`)),
      })),
      notes: section.notes.map((note, n) => ({
        ...note,
        id: to(note.id, `sections[${s}].notes[${n}].id`),
        itemId: toOptional(note.itemId, `sections[${s}].notes[${n}].itemId`),
      })),
      parkingPlaceId: toOptional(section.parkingPlaceId, `sections[${s}].parkingPlaceId`),
      weatherPlaceIds: section.weatherPlaceIds.map((placeId, w) => to(placeId, `sections[${s}].weatherPlaceIds[${w}]`)),
    })),
    sensitive: document.sensitive.map((detail, d) => ({
      ...detail,
      id: to(detail.id, `sensitive[${d}].id`),
      target: detail.target && { ...detail.target, id: to(detail.target.id, `sensitive[${d}].target.id`) },
    })),
    todoCategories: document.todoCategories.map((category, c) => ({ ...category, id: to(category.id, `todoCategories[${c}].id`) })),
    todos: document.todos.map((todo, t) => ({
      ...todo,
      categoryId: toOptional(todo.categoryId, `todos[${t}].categoryId`),
      id: to(todo.id, `todos[${t}].id`),
      sectionId: toOptional(todo.sectionId, `todos[${t}].sectionId`),
    })),
  };

  return { document: remapped, idMap };
}

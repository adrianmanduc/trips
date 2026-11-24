import type { TripView } from "./trip-days";

type Section = TripView["sections"][number];
type Item = Section["items"][number];
type Note = Section["notes"][number];
type Place = TripView["places"][number];

export type DayTimelineEntry = {
  item: Item,
  /** The item's places in order: one venue, or a meal slot's options. */
  places: Place[],
  /** Day notes attached to this item. */
  notes: Note[]
};

export type DayDetail = {
  section: Section,
  stay: TripView["accommodations"][number] | null,
  drivingPlan: TripView["drivingPlans"][number] | null,
  parkingPlace: Place | null,
  /** The day's weather places in order; ids that match no place are skipped. */
  weatherPlaces: Place[],
  timeline: DayTimelineEntry[],
  /** Day notes not attached to an item. */
  notes: Note[],
  todos: TripView["todos"][number][]
};

const byId = <T extends { id: string }>(records: readonly T[], id: string | undefined): T | null =>
  (id ? records.find((record) => record.id === id) ?? null : null);

/**
 * Everything one day's page shows, with its references resolved within the
 * trip: the stay, the drive, parking and weather places, each timeline item's
 * places and notes, the day's own notes and its to-dos. Works on the complete
 * trip and on the shareable view alike; null when the day is not in the trip.
 */
export function describeDayDetail(trip: TripView, sectionId: string): DayDetail | null {
  const section = (trip.sections as Section[]).find((candidate) => candidate.id === sectionId);

  if (!section) {
    return null;
  }

  const places = trip.places;
  const notes = section.notes as Note[];

  return {
    drivingPlan: byId(trip.drivingPlans, section.drivingPlanId),
    notes: notes.filter((note) => !note.itemId),
    parkingPlace: byId(places, section.parkingPlaceId),
    section,
    stay: byId<TripView["accommodations"][number]>(trip.accommodations, section.accommodationId),
    timeline: section.items.map((item) => ({
      item,
      notes: notes.filter((note) => note.itemId === item.id),
      places: item.placeIds.flatMap((placeId) => byId(places, placeId) ?? []),
    })),
    todos: (trip.todos as TripView["todos"][number][]).filter((todo) => todo.sectionId === sectionId),
    weatherPlaces: section.weatherPlaceIds.flatMap((placeId) => byId(places, placeId) ?? []),
  };
}

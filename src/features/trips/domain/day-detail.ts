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

type Rental = TripView["carRentals"][number];

/** A rental car picked up or dropped off on a day; shown on its timeline. */
export type CarEvent = {
  kind: "pickUp" | "dropOff",
  rental: Rental,
  /** The rental's pick-up or drop-off end (date, time, location, place). */
  end: Rental["pickUp"],
  place: Place | null
};

/** One row of a day's timeline: a planned item, or a rental car event placed among them. */
export type DayTimelineRow =
  | ({ row: "item" } & DayTimelineEntry)
  | ({ row: "car" } & CarEvent);

export type DayDetail = {
  section: Section,
  stay: TripView["accommodations"][number] | null,
  /** Null when the trip doesn't use a rental car (`rentsCar` off). */
  drivingPlan: TripView["drivingPlans"][number] | null,
  /** Null when the trip doesn't use a rental car (`rentsCar` off). */
  parkingPlace: Place | null,
  /** Rental cars picked up or dropped off this day; empty when `rentsCar` is off. */
  carEvents: CarEvent[],
  /** The trip uses a rental car (`rentsCar`): drives, parking and car events apply. */
  selfDrive: boolean,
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
  // Without a rental car the trip has no drives, parking or car events to show (the data is kept).
  const driving = trip.rentsCar;
  const carEvents: CarEvent[] = driving && section.date
    ? (trip.carRentals as Rental[]).flatMap((rental) => (["pickUp", "dropOff"] as const)
      .filter((kind) => rental[kind].date === section.date)
      .map((kind) => ({ end: rental[kind], kind, place: byId(places, rental[kind].placeId), rental })))
    : [];

  return {
    carEvents,
    selfDrive: driving,
    drivingPlan: driving ? byId(trip.drivingPlans, section.drivingPlanId) : null,
    notes: notes.filter((note) => !note.itemId),
    parkingPlace: driving ? byId(places, section.parkingPlaceId) : null,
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

/** Minutes after midnight of the first `H:MM` in a time label ("~13:05–15:05" → 785), or null. */
export function firstMinutes(label: string | undefined): number | null {
  const match = label ? /(\d{1,2}):(\d{2})/.exec(label) : null;

  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * When an item happens on its day, in minutes: its time label, else its
 * start time; an item that started on an earlier day (an overnight flight)
 * counts from its arrival.
 */
export function itemMinutes(item: Item, date: string | undefined): number | null {
  if (item.timeLabel) {
    return firstMinutes(item.timeLabel);
  }

  const startedEarlier = Boolean(date && item.start?.date && item.start.date < date);

  return firstMinutes(startedEarlier ? item.end?.time : item.start?.time);
}

/**
 * A day's timeline with its car events placed among the items. A timed event
 * goes after the last item that starts no later than it (or before the first
 * timed item when all start later); one without a time goes after the day's
 * opening flights (pick-up) or before its closing flights (drop-off), so
 * "land, then collect the car" reads in order.
 */
export function timelineRows(detail: Pick<DayDetail, "timeline" | "carEvents" | "section">): DayTimelineRow[] {
  const rows: DayTimelineRow[] = detail.timeline.map((entry) => ({ row: "item", ...entry }));
  const minutesOf = (row: DayTimelineRow) => (row.row === "item" ? itemMinutes(row.item, detail.section.date) : firstMinutes(row.end.time));

  for (const event of detail.carEvents) {
    const minutes = firstMinutes(event.end.time);
    let index: number;

    if (minutes !== null) {
      const timed = rows.map((row, position) => ({ minutes: minutesOf(row), position })).filter((row) => row.minutes !== null);
      const earlier = timed.filter((row) => (row.minutes as number) <= minutes).at(-1);

      index = earlier ? earlier.position + 1 : timed[0]?.position ?? rows.length;
    } else if (event.kind === "pickUp") {
      const afterFlights = rows.findIndex((row) => row.row !== "item" || row.item.type !== "flight");
      index = afterFlights === -1 ? rows.length : afterFlights;
    } else {
      let trailing = rows.length;

      while (trailing > 0 && rows[trailing - 1].row === "item" && (rows[trailing - 1] as { item: Item }).item.type === "flight") {
        trailing -= 1;
      }

      index = trailing;
    }

    rows.splice(index, 0, { row: "car", ...event });
  }

  return rows;
}

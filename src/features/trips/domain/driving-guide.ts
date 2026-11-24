import type { TripView } from "./trip-days";

type Rental = TripView["carRentals"][number];
type Plan = TripView["drivingPlans"][number];
type Section = TripView["sections"][number];

export type DrivingGroup = {
  /** The rental in use for these drives; null for drives outside every rental's dates (or undated). */
  rental: Rental | null,
  drives: { plan: Plan, sectionIds: string[], date: string | null }[]
};

/**
 * The driving guide's structure: every driving plan, in the order of the
 * first day that uses it (plans no day uses come last), grouped under the
 * rental whose pick-up to drop-off dates cover that day. Rentals with no
 * drive still get a group, so a car booked for idle days is not hidden.
 */
export function groupDrivesByRental(trip: TripView): DrivingGroup[] {
  const sections = trip.sections as Section[];
  const rentals = [...(trip.carRentals as Rental[])].sort((a, b) => a.pickUp.date.localeCompare(b.pickUp.date));
  const drives = trip.drivingPlans.map((plan) => {
    const using = sections.filter((section) => section.drivingPlanId === plan.id);
    const date = using.find((section) => section.date)?.date ?? null;

    return { date, firstIndex: using.length > 0 ? sections.indexOf(using[0]) : Number.MAX_SAFE_INTEGER, plan, sectionIds: using.map((section) => section.id) };
  }).sort((a, b) => a.firstIndex - b.firstIndex);

  const rentalFor = (date: string | null) => (date
    ? rentals.find((rental) => rental.pickUp.date <= date && date <= rental.dropOff.date) ?? null
    : null);

  const groups: DrivingGroup[] = rentals.map((rental) => ({ drives: [], rental }));
  const unassigned: DrivingGroup = { drives: [], rental: null };

  for (const { date, plan, sectionIds } of drives) {
    const rental = rentalFor(date);
    const group = rental ? groups.find((candidate) => candidate.rental === rental) : unassigned;

    group?.drives.push({ date, plan, sectionIds });
  }

  return unassigned.drives.length > 0 ? [...groups, unassigned] : groups;
}

/**
 * A Google Maps directions link from the plan's start through its stops to
 * its end, by name (the stop's place address when it has one).
 */
export function directionsLink(plan: Plan, places: TripView["places"]): string | null {
  const label = (text: string | undefined, placeId: string | undefined) => {
    const place = placeId ? places.find((candidate) => candidate.id === placeId) : undefined;

    return place?.address ?? place?.name ?? text;
  };
  const origin = label(plan.origin?.text, plan.origin?.placeId);
  const destination = label(plan.destination?.text, plan.destination?.placeId);

  if (!origin || !destination) {
    return null;
  }

  // Stops that repeat the start or end (a list that begins and ends at the hotel) are not waypoints.
  const waypoints = plan.stops
    .map((stop) => label(stop.label, stop.placeId))
    .filter((stop): stop is string => Boolean(stop) && stop !== origin && stop !== destination);
  const params = new URLSearchParams({ api: "1", destination, origin, travelmode: "driving" });

  if (waypoints.length > 0) {
    params.set("waypoints", waypoints.join("|"));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

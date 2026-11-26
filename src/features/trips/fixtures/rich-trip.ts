import type { TripDocumentInput } from "../schema/trip-document";

/**
 * Synthetic trip used across tests. Names, places and values are invented;
 * never put real trip data in fixtures.
 *
 * Covers: three days sharing one stay, a meal slot with three venue options,
 * a flight across time zones, a driving plan with stops, trip-wide and day
 * to-dos with categories, shareable and private notes, a resource, private
 * details on several targets, a day with two weather places, a rental car and
 * an item with a Google place id. Values
 * containing SENTINEL must never appear in a Highlights view.
 */

export const RICH_TRIP_IDS = {
  trip: "10000000-0000-4000-8000-000000000000",
  ideas: "10000000-0000-4000-8000-000000000001",
  day1: "10000000-0000-4000-8000-000000000002",
  day2: "10000000-0000-4000-8000-000000000003",
  day3: "10000000-0000-4000-8000-000000000004",
  flight: "10000000-0000-4000-8000-000000000010",
  lunchSlot: "10000000-0000-4000-8000-000000000011",
  walk: "10000000-0000-4000-8000-000000000012",
  drive: "10000000-0000-4000-8000-000000000013",
  boatBooking: "10000000-0000-4000-8000-000000000020",
  dayNote: "10000000-0000-4000-8000-000000000030",
  itemNote: "10000000-0000-4000-8000-000000000031",
  privateDayNote: "10000000-0000-4000-8000-000000000032",
  planningNote: "10000000-0000-4000-8000-000000000033",
  cafeA: "10000000-0000-4000-8000-000000000040",
  cafeB: "10000000-0000-4000-8000-000000000041",
  cafeC: "10000000-0000-4000-8000-000000000042",
  lookout: "10000000-0000-4000-8000-000000000043",
  carPark: "10000000-0000-4000-8000-000000000044",
  lakeTown: "10000000-0000-4000-8000-000000000045",
  hillTown: "10000000-0000-4000-8000-000000000046",
  lodge: "10000000-0000-4000-8000-000000000050",
  coastDrive: "10000000-0000-4000-8000-000000000060",
  stop1: "10000000-0000-4000-8000-000000000061",
  stop2: "10000000-0000-4000-8000-000000000062",
  documents: "10000000-0000-4000-8000-000000000070",
  bookings: "10000000-0000-4000-8000-000000000071",
  visaTodo: "10000000-0000-4000-8000-000000000080",
  dayTodo: "10000000-0000-4000-8000-000000000081",
  doneTodo: "10000000-0000-4000-8000-000000000082",
  driveFolder: "10000000-0000-4000-8000-000000000090",
  lodgePrice: "10000000-0000-4000-8000-0000000000a0",
  boatReference: "10000000-0000-4000-8000-0000000000a1",
  travellerDetail: "10000000-0000-4000-8000-0000000000a2",
  tripNote: "10000000-0000-4000-8000-0000000000a3",
  carRental: "10000000-0000-4000-8000-0000000000b0",
  carReference: "10000000-0000-4000-8000-0000000000b1",
} as const;

const ids = RICH_TRIP_IDS;

export const richTripDocument: TripDocumentInput = {
  accommodations: [
    {
      address: "1 Lakeside Road, Lake Town",
      area: "Lake Town",
      checkIn: "2030-03-01",
      checkInWindow: "14:00–18:00",
      checkOut: "2030-03-04",
      id: ids.lodge,
      links: [{ label: "Directions", url: "https://maps.example.test/lodge" }],
      name: "Lakeside Lodge",
      placeId: ids.lakeTown,
      reservationUrl: "https://booking.example.test/SENTINEL-RESERVATION",
      status: "booked_paid",
    },
  ],
  carRentals: [
    {
      company: "Lakes Car Hire",
      dropOff: { date: "2030-03-03", location: "Lake Town depot", placeId: ids.lakeTown, time: "10:00" },
      id: ids.carRental,
      links: [{ label: "Depot map", url: "https://maps.example.test/car-depot" }],
      notes: "SENTINEL-CAR-NOTE",
      pickUp: { date: "2030-03-01", location: "Coast Airport, rental desk", time: "13:50" },
      reservationUrl: "https://booking.example.test/SENTINEL-CAR-RESERVATION",
      status: "booked",
      vehicle: "Compact SUV or similar",
    },
  ],
  drivingPlans: [
    {
      destination: { placeId: ids.lakeTown, text: "Lake Town" },
      estimatedTravel: "3–4h",
      id: ids.coastDrive,
      origin: { text: "Airport" },
      stops: [
        { id: ids.stop1, label: "Cliff lookout", parkingTip: "Small car park, arrive early", placeId: ids.lookout },
        { id: ids.stop2, label: "Fruit stand", optional: true },
      ],
      title: "Airport to Lake Town",
    },
  ],
  id: ids.trip,
  places: [
    {
      id: ids.cafeA, kind: "cafe", locality: "Lake Town", mealTypes: ["lunch"], name: "Blue Door Cafe"
    },
    {
      id: ids.cafeB, kind: "restaurant", locality: "Lake Town", mealTypes: ["lunch", "dinner"], name: "Harbour Kitchen"
    },
    { id: ids.cafeC, kind: "cafe", locality: "Lake Town", name: "Corner Bakery" },
    {
      coordinateSource: "maps_url",
      coordinates: { lat: -44.6, lng: 168.1 },
      id: ids.lookout,
      kind: "attraction",
      name: "Cliff Lookout",
    },
    { id: ids.carPark, kind: "parking", name: "Lakefront car park" },
    { id: ids.lakeTown, kind: "weather", name: "Lake Town" },
    { id: ids.hillTown, kind: "weather", name: "Hill Town" },
  ],
  planningNotes: [
    { id: ids.planningNote, kind: "preference", text: "Relaxed pace, short walks only", visibility: "shareable" },
  ],
  resources: [
    { id: ids.driveFolder, kind: "google_drive", title: "Trip folder", url: "https://drive.google.com/drive/folders/SENTINEL-DRIVE" },
  ],
  countries: ["NZ", "AU"],
  rentsCar: true,
  schemaVersion: 5,
  sections: [
    {
      id: ids.ideas,
      items: [{ googlePlaceId: "ChIJ-example-glow-worm-cave", id: ids.walk, title: "Glow-worm walk", type: "activity" }],
      title: "Ideas",
    },
    {
      accommodationId: ids.lodge,
      bookingNote: "SENTINEL-BOOKING-NOTE",
      bookings: [{ detail: "SENTINEL-BOOKING-DETAIL", id: ids.boatBooking, name: "Boat cruise", status: "booked_paid" }],
      date: "2030-03-01",
      details: {
        optionalIdeas: ["Sunset at the jetty"],
        planB: { text: "Visit the museum instead", trigger: "If it rains" },
        walks: [{ distance: "2 km", duration: "40 min", grade: "Easy", name: "Lakeshore loop" }],
        weather: { forecastText: "Sunny, 22°C" },
      },
      drivingPlanId: ids.coastDrive,
      id: ids.day1,
      items: [
        {
          end: { date: "2030-03-01", time: "13:20", timeZone: "Pacific/Auckland" },
          id: ids.flight,
          priority: "booked",
          start: { date: "2030-02-28", time: "21:05", timeZone: "Australia/Sydney" },
          state: "confirmed",
          title: "Flight to the coast",
          type: "flight",
        },
        {
          id: ids.lunchSlot,
          placeIds: [ids.cafeA, ids.cafeB, ids.cafeC],
          timeLabel: "~12:30",
          title: "Lunch",
          type: "meal",
        },
        {
          drivingPlanId: ids.coastDrive, id: ids.drive, timeLabel: "Afternoon", title: "Drive to Lake Town", type: "drive"
        },
      ],
      notes: [
        { id: ids.dayNote, kind: "tip", text: "Fuel up before the pass", visibility: "shareable" },
        { id: ids.itemNote, itemId: ids.lunchSlot, text: "Blue Door closes at 15:00", visibility: "shareable" },
        { id: ids.privateDayNote, text: "SENTINEL-PRIVATE-NOTE" },
      ],
      overnight: { kind: "place", label: "Lake Town" },
      pace: "busy",
      parkingPlaceId: ids.carPark,
      start: "07:30",
      title: "Arrival and drive",
      travel: "3–4h",
      weatherPlaceIds: [ids.lakeTown, ids.hillTown],
    },
    {
      accommodationId: ids.lodge, date: "2030-03-02", id: ids.day2, pace: "relaxed", title: "Lake day"
    },
    { accommodationId: ids.lodge, date: "2030-03-03", id: ids.day3, title: "Hills" },
  ],
  sensitive: [
    { category: "price", fields: { amount: 640, currency: "EUR", label: "SENTINEL-PRICE" }, id: ids.lodgePrice, target: { id: ids.lodge, type: "accommodation" } },
    { category: "booking_reference", fields: { reference: "SENTINEL-REF-123" }, id: ids.boatReference, target: { id: ids.boatBooking, type: "bookingItem" } },
    { category: "personal", fields: { label: "Passport", value: "SENTINEL-PASSPORT" }, id: ids.travellerDetail },
    { category: "private_note", fields: { text: "SENTINEL-TRIP-NOTE" }, id: ids.tripNote, target: { id: ids.day1, type: "section" } },
    {
      category: "booking_reference",
      fields: { provider: "Lakes Car Hire", reference: "SENTINEL-CAR-REF" },
      id: ids.carReference,
      target: { id: ids.carRental, type: "carRental" },
    },
  ],
  slug: "coast-and-lakes",
  status: "planned",
  summary: "A relaxed self-drive along the coast and the lakes.",
  timeZone: "Pacific/Auckland",
  title: "Coast and Lakes",
  todoCategories: [
    { id: ids.documents, subtitle: "Before leaving home", title: "Documents", urgent: true },
    { id: ids.bookings, title: "Bookings" },
  ],
  todos: [
    {
      categoryId: ids.documents, dueDate: "2030-02-01", id: ids.visaTodo, title: "Apply for the visa", visibility: "shareable"
    },
    { categoryId: ids.bookings, id: ids.dayTodo, sectionId: ids.day1, title: "Confirm the boat time" },
    { completedAt: "2030-01-10T09:00:00Z", id: ids.doneTodo, status: "done", title: "Book the flights" },
  ],
  travelWindow: { endDate: "2030-03-03", startDate: "2030-03-01" },
};

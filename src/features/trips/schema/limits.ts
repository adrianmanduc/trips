/**
 * Size limits for Trip JSON. Text limits mirror the database CHECK constraints
 * in supabase/migrations/20261123000300_create_trip_schema.sql.
 */
export const TRIP_DOCUMENT_LIMITS = {
  /** Checked on the raw text before parsing. */
  maxBytes: 2 * 1024 * 1024,
  sections: 400,
  itemsPerSection: 200,
  bookingsPerSection: 50,
  notesPerSection: 200,
  planningNotes: 500,
  places: 2000,
  accommodations: 200,
  drivingPlans: 400,
  stopsPerPlan: 60,
  carRentals: 20,
  todoCategories: 100,
  todos: 2000,
  resources: 100,
  sensitive: 2000,
  links: 20,
  placesPerItem: 30,
  /** Mirrored by `trip_validate` in the database. */
  weatherPlacesPerSection: 10,
  optionalIdeas: 50,
  walks: 30,
  mealTypes: 10,
} as const;

export const TEXT_LIMITS = {
  slug: 80,
  title: 200,
  itemTitle: 300,
  todoTitle: 500,
  short: 100,
  label: 200,
  medium: 300,
  location: 500,
  long: 1000,
  note: 4000,
  noteText: 8000,
  url: 2048,
  polyline: 200_000,
} as const;

import { z } from "zod";

import { COUNTRY_CODES, MAX_TRIP_COUNTRIES } from "@/utils/countries";

import { TRIP_DOCUMENT_LIMITS as LIMITS, TEXT_LIMITS } from "./limits";

/**
 * Trip JSON (current version: `TRIP_SCHEMA_VERSION`): the canonical, versioned
 * file format for import and full export. It is the authority for document
 * shape; `schemas/trip.v<version>.schema.json` is generated from it for editor
 * autocomplete (`pnpm schema:generate`). Older versions are upgraded on import
 * (`domain/trip-document-versions.ts`).
 *
 * Conventions:
 * - camelCase keys; optional fields are omitted rather than null.
 * - Array order is display order (days, items, stops, to-dos, ...).
 * - Every record has a stable UUID that is unique across the document.
 *   References point at those ids and are checked by `validate-references`.
 * - Local calendar dates are `YYYY-MM-DD`, local times `HH:MM` (24h), zones
 *   are IANA names. Real-date and zone checks run in `parse-trip-document`.
 * - No transforms, so the JSON Schema export stays exact.
 */

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

const id = z.uuid();
/** Required text: at least one non-space character. */
export const nonBlank = (max: number) => z.string().min(1).max(max)
  .regex(/\S/);
/** Optional-content text with a length cap. */
export const text = (max: number) => z.string().max(max);
/** `YYYY-MM-DD`. Whether the date exists is checked separately. */
export const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** `HH:MM`, 24-hour clock. */
export const localTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** IANA zone name shape; existence is checked separately. */
export const timeZoneSchema = z.string().min(1).max(64)
  .regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/);
export const httpUrl = z.string().max(TEXT_LIMITS.url).regex(/^https?:\/\/\S+$/);
export const httpsUrl = z.string().max(TEXT_LIMITS.url).regex(/^https:\/\/\S+$/);

export const linkSchema = z.strictObject({
  label: text(TEXT_LIMITS.label).optional(),
  url: httpUrl,
});

export const linkListSchema = z.array(linkSchema).max(LIMITS.links);
const links = linkListSchema.default([]);

export const visibilitySchema = z.enum(["shareable", "private"]);
const visibility = visibilitySchema.default("private");

// ---------------------------------------------------------------------------
// Enumerations (mirror the database enums)
// ---------------------------------------------------------------------------

export const tripStatusSchema = z.enum(["draft", "planned", "archived"]);
export const paceSchema = z.enum(["relaxed", "moderate", "busy", "travel_day", "flexible"]);
export const overnightKindSchema = z.enum(["place", "in_transit", "none"]);
export const itemTypeSchema = z.enum(["flight", "drive", "lodging", "activity", "venue", "meal", "note"]);
export const itemStateSchema = z.enum(["idea", "tentative", "confirmed"]);
export const itemPrioritySchema = z.enum(["must", "flexible", "optional", "booked"]);
export const placeKindSchema = z.enum([
  "restaurant", "cafe", "attraction", "parking", "weather", "lodging", "airport", "stop", "other",
]);
export const coordinateSourceSchema = z.enum(["manual", "maps_url", "import", "google_places"]);
export const bookingStatusSchema = z.enum([
  "booked_paid", "booked", "required", "optional", "no_booking", "pending",
]);
export const todoStatusSchema = z.enum(["open", "done"]);
export type TodoStatus = z.infer<typeof todoStatusSchema>;
export const noteKindSchema = z.enum([
  "note", "tip", "warning", "decision", "preference", "open_question", "idea",
]);
export const resourceKindSchema = z.enum(["google_drive", "link"]);
/** What an expense is for, on the budget page (v5). */
export const expenseCategorySchema = z.enum([
  "flights", "accommodation", "car_rental", "experiences", "food", "transport", "other",
]);
export type ExpenseCategory = z.infer<typeof expenseCategorySchema>;
export const sensitiveTargetTypeSchema = z.enum([
  "section", "item", "accommodation", "bookingItem", "place", "drivingPlan", "carRental",
]);

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

export const travelWindowSchema = z.union([
  z.strictObject({
    month: z.int().min(1).max(12),
    year: z.int().min(1900).max(2200)
      .optional(),
  }),
  z.strictObject({
    startDate: localDateSchema,
    endDate: localDateSchema,
  }),
]);

export const localDateTimeSchema = z.strictObject({
  date: localDateSchema.optional(),
  time: localTimeSchema.optional(),
  timeZone: timeZoneSchema.optional(),
});

export const coordinatesSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const placeSchema = z.strictObject({
  id,
  name: nonBlank(TEXT_LIMITS.title),
  kind: placeKindSchema.default("other"),
  locality: text(TEXT_LIMITS.label).optional(),
  address: text(TEXT_LIMITS.location).optional(),
  mealTypes: z.array(nonBlank(TEXT_LIMITS.short)).max(LIMITS.mealTypes).default([]),
  notes: text(TEXT_LIMITS.note).optional(),
  links,
  coordinates: coordinatesSchema.optional(),
  coordinateSource: coordinateSourceSchema.optional(),
  googlePlaceId: text(TEXT_LIMITS.medium).optional(),
  mapsUrl: httpsUrl.optional(),
});

export const accommodationSchema = z.strictObject({
  id,
  name: nonBlank(TEXT_LIMITS.title),
  area: text(TEXT_LIMITS.label).optional(),
  address: text(TEXT_LIMITS.location).optional(),
  placeId: id.optional(),
  checkIn: localDateSchema.optional(),
  checkOut: localDateSchema.optional(),
  status: bookingStatusSchema.optional(),
  statusNote: text(500).optional(),
  checkInWindow: text(TEXT_LIMITS.short).optional(),
  checkOutWindow: text(TEXT_LIMITS.short).optional(),
  breakfast: text(TEXT_LIMITS.medium).optional(),
  kitchen: text(TEXT_LIMITS.medium).optional(),
  parking: text(500).optional(),
  facilities: text(TEXT_LIMITS.long).optional(),
  freeCancellationUntil: localDateSchema.optional(),
  /** Shareable links such as directions or a map pin. */
  links,
  /** Private: shown to workspace members and Full trip viewers only. */
  reservationUrl: httpUrl.optional(),
  note: text(TEXT_LIMITS.note).optional(),
});

export const routeEndSchema = z.strictObject({
  text: text(TEXT_LIMITS.medium).optional(),
  placeId: id.optional(),
});

export const drivingStopSchema = z.strictObject({
  id,
  label: nonBlank(TEXT_LIMITS.medium),
  optional: z.boolean().default(false),
  parkingTip: text(TEXT_LIMITS.long).optional(),
  placeId: id.optional(),
});

export const drivingPlanSchema = z.strictObject({
  id,
  title: nonBlank(TEXT_LIMITS.title),
  origin: routeEndSchema.optional(),
  destination: routeEndSchema.optional(),
  estimatedTravel: text(TEXT_LIMITS.short).optional(),
  distance: text(TEXT_LIMITS.short).optional(),
  notes: text(TEXT_LIMITS.note).optional(),
  links,
  routePolyline: text(TEXT_LIMITS.polyline).optional(),
  stops: z.array(drivingStopSchema).max(LIMITS.stopsPerPlan).default([]),
});

/** Where and when a rental car is picked up or dropped off (v4). */
export const rentalEndSchema = z.strictObject({
  date: localDateSchema,
  time: localTimeSchema.optional(),
  location: text(TEXT_LIMITS.location).optional(),
  placeId: id.optional(),
});

export const carRentalSchema = z.strictObject({
  id,
  company: nonBlank(TEXT_LIMITS.title),
  /** e.g. "Toyota RAV4 or similar". */
  vehicle: text(TEXT_LIMITS.short).optional(),
  pickUp: rentalEndSchema,
  dropOff: rentalEndSchema,
  status: bookingStatusSchema.optional(),
  notes: text(TEXT_LIMITS.note).optional(),
  /** Shareable links such as the depot's map pin. */
  links,
  /** Private: shown to workspace members and Full trip viewers only. */
  reservationUrl: httpUrl.optional(),
});

export const itemSchema = z.strictObject({
  id,
  type: itemTypeSchema,
  title: nonBlank(TEXT_LIMITS.itemTitle),
  description: text(TEXT_LIMITS.note).optional(),
  state: itemStateSchema.default("tentative"),
  priority: itemPrioritySchema.optional(),
  /** Free-text time such as "~08:30" or "Evening". */
  timeLabel: text(TEXT_LIMITS.short).optional(),
  start: localDateTimeSchema.optional(),
  end: localDateTimeSchema.optional(),
  location: text(TEXT_LIMITS.location).optional(),
  links,
  /** One place for a venue or attraction; several for a meal slot's options. */
  placeIds: z.array(id).max(LIMITS.placesPerItem).default([]),
  accommodationId: id.optional(),
  drivingPlanId: id.optional(),
  /** Google Maps place id of the item's location (v4). */
  googlePlaceId: text(TEXT_LIMITS.medium).optional(),
});

export const bookingItemSchema = z.strictObject({
  id,
  name: nonBlank(TEXT_LIMITS.itemTitle),
  status: bookingStatusSchema.default("pending"),
  /** Private: booking detail line. */
  detail: text(2000).optional(),
  /** Private: official or reservation link. */
  link: httpUrl.optional(),
});

export const noteSchema = z.strictObject({
  id,
  kind: noteKindSchema.default("note"),
  text: nonBlank(TEXT_LIMITS.noteText),
  visibility,
  /** Attaches a day note to one of that day's items. */
  itemId: id.optional(),
});

export const walkSchema = z.strictObject({
  name: nonBlank(TEXT_LIMITS.title),
  grade: text(TEXT_LIMITS.short).optional(),
  distance: text(TEXT_LIMITS.short).optional(),
  duration: text(TEXT_LIMITS.short).optional(),
  terrain: text(TEXT_LIMITS.medium).optional(),
  notes: text(TEXT_LIMITS.long).optional(),
  link: httpUrl.optional(),
});

export const dayDetailsSchema = z.strictObject({
  optionalIdeas: z.array(nonBlank(TEXT_LIMITS.long)).max(LIMITS.optionalIdeas).optional(),
  planB: z.strictObject({
    trigger: text(TEXT_LIMITS.medium).optional(),
    text: nonBlank(TEXT_LIMITS.note),
  }).optional(),
  walks: z.array(walkSchema).max(LIMITS.walks).optional(),
  weather: z.strictObject({
    forecastText: text(TEXT_LIMITS.long).optional(),
    forecastDate: localDateSchema.optional(),
    link: httpUrl.optional(),
  }).optional(),
  parking: text(TEXT_LIMITS.long).optional(),
});

export const sectionSchema = z.strictObject({
  id,
  /** A dated day; omit for an undated section. */
  date: localDateSchema.optional(),
  title: nonBlank(TEXT_LIMITS.title),
  summary: text(TEXT_LIMITS.note).optional(),
  start: text(TEXT_LIMITS.title).optional(),
  travel: text(TEXT_LIMITS.title).optional(),
  pace: paceSchema.optional(),
  rhythmNote: text(500).optional(),
  themeTag: text(60).optional(),
  /**
   * The day's own IANA time zone, when it differs from the trip's (v6): a day
   * in Sydney on a New Zealand trip. "Today", Now / Next and the day's times
   * are read on it; without one, on the trip's zone.
   */
  timeZone: timeZoneSchema.optional(),
  overnight: z.strictObject({
    kind: overnightKindSchema,
    label: text(TEXT_LIMITS.title).optional(),
  }).optional(),
  /** Private: the day's booking or reservation note. */
  bookingNote: text(TEXT_LIMITS.note).optional(),
  drivingPlanId: id.optional(),
  accommodationId: id.optional(),
  /** Places whose weather the day shows, in display order (v3). */
  weatherPlaceIds: z.array(id).max(LIMITS.weatherPlacesPerSection).default([]),
  parkingPlaceId: id.optional(),
  details: dayDetailsSchema.default({}),
  items: z.array(itemSchema).max(LIMITS.itemsPerSection).default([]),
  bookings: z.array(bookingItemSchema).max(LIMITS.bookingsPerSection).default([]),
  notes: z.array(noteSchema).max(LIMITS.notesPerSection).default([]),
});

export const todoCategorySchema = z.strictObject({
  id,
  title: nonBlank(TEXT_LIMITS.title),
  subtitle: text(TEXT_LIMITS.medium).optional(),
  urgent: z.boolean().default(false),
});

export const todoSchema = z.strictObject({
  id,
  title: nonBlank(TEXT_LIMITS.todoTitle),
  details: text(TEXT_LIMITS.note).optional(),
  status: todoStatusSchema.default("open"),
  /** ISO 8601 instant; required when status is done. */
  completedAt: z.iso.datetime({ offset: true }).optional(),
  dueDate: localDateSchema.optional(),
  /** Omit for a trip-wide task. */
  sectionId: id.optional(),
  categoryId: id.optional(),
  visibility,
});

export const resourceSchema = z.strictObject({
  id,
  title: nonBlank(TEXT_LIMITS.title),
  url: httpsUrl,
  kind: resourceKindSchema.default("link"),
  description: text(TEXT_LIMITS.long).optional(),
  visibility,
});

const sensitiveTarget = z.strictObject({
  type: sensitiveTargetTypeSchema,
  id,
}).optional();

/** Private details. Workspace members and Full trip viewers only; never in Highlights. */
export const sensitiveSchema = z.discriminatedUnion("category", [
  z.strictObject({
    id,
    category: z.literal("price"),
    target: sensitiveTarget,
    fields: z.strictObject({
      amount: z.number().min(0).max(100_000_000),
      /** ISO 4217 code, e.g. EUR. */
      currency: z.string().regex(/^[A-Z]{3}$/),
      label: text(TEXT_LIMITS.label).optional(),
      note: text(TEXT_LIMITS.long).optional(),
      /** The budget group this cost belongs to (v5); without one it follows what it is attached to. */
      expenseCategory: expenseCategorySchema.optional(),
      /** Already paid (v5); absent or false: still to pay. */
      paid: z.boolean().optional(),
    }),
  }),
  /**
   * The trip's budget settings (v5): the currency totals are shown in, and how
   * much of it one unit of each other currency is worth (planning rates the
   * planner types, not live ones). Trip-wide, at most one per trip.
   */
  z.strictObject({
    id,
    category: z.literal("budget_settings"),
    target: sensitiveTarget,
    fields: z.strictObject({
      baseCurrency: z.string().regex(/^[A-Z]{3}$/),
      rates: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().positive().max(1_000_000)),
    }),
  }),
  z.strictObject({
    id,
    category: z.literal("booking_reference"),
    target: sensitiveTarget,
    fields: z.strictObject({
      reference: nonBlank(TEXT_LIMITS.label),
      provider: text(TEXT_LIMITS.label).optional(),
      note: text(TEXT_LIMITS.long).optional(),
    }),
  }),
  z.strictObject({
    id,
    category: z.literal("personal"),
    target: sensitiveTarget,
    fields: z.strictObject({
      label: nonBlank(TEXT_LIMITS.label),
      value: nonBlank(TEXT_LIMITS.long),
    }),
  }),
  z.strictObject({
    id,
    category: z.literal("private_note"),
    target: sensitiveTarget,
    fields: z.strictObject({
      text: nonBlank(TEXT_LIMITS.note),
    }),
  }),
]);

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

/** See `domain/trip-document-versions.ts` before changing: every bump needs an upgrade step. */
export const TRIP_SCHEMA_VERSION = 6;

/** ISO 3166-1 alpha-2, e.g. "NZ". */
export const countryCodeSchema = z.enum(COUNTRY_CODES);

export const tripCountriesSchema = z.array(countryCodeSchema).max(MAX_TRIP_COUNTRIES)
  .refine((codes) => new Set(codes).size === codes.length, { message: "Countries must not repeat" });

export const tripDocumentSchema = z.strictObject({
  schemaVersion: z.literal(TRIP_SCHEMA_VERSION),
  id,
  slug: z.string().min(1).max(TEXT_LIMITS.slug)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: nonBlank(TEXT_LIMITS.title),
  status: tripStatusSchema.default("draft"),
  summary: text(TEXT_LIMITS.note).optional(),
  travelWindow: travelWindowSchema.optional(),
  /** Countries the trip visits, in the planner's order (v2). */
  countries: tripCountriesSchema.default([]),
  /** Whether the travellers rent a car on this trip (v4). */
  rentsCar: z.boolean().default(false),
  /** The trip's home time zone; "today" in Travel mode is computed in it. */
  timeZone: timeZoneSchema.default("UTC"),
  /** Trip-wide notes (preferences, open questions, ideas, ...). */
  planningNotes: z.array(noteSchema).max(LIMITS.planningNotes).default([]),
  sections: z.array(sectionSchema).max(LIMITS.sections).default([]),
  places: z.array(placeSchema).max(LIMITS.places).default([]),
  accommodations: z.array(accommodationSchema).max(LIMITS.accommodations).default([]),
  drivingPlans: z.array(drivingPlanSchema).max(LIMITS.drivingPlans).default([]),
  /** Rental cars, in display order (v4). */
  carRentals: z.array(carRentalSchema).max(LIMITS.carRentals).default([]),
  todoCategories: z.array(todoCategorySchema).max(LIMITS.todoCategories).default([]),
  todos: z.array(todoSchema).max(LIMITS.todos).default([]),
  resources: z.array(resourceSchema).max(LIMITS.resources).default([]),
  sensitive: z.array(sensitiveSchema).max(LIMITS.sensitive).default([]),
});

/** A document as written in a file (defaults not yet applied). */
export type TripDocumentInput = z.input<typeof tripDocumentSchema>;
/** A parsed document with defaults applied. */
export type TripDocument = z.output<typeof tripDocumentSchema>;
export type TripSection = TripDocument["sections"][number];
export type TripItem = TripSection["items"][number];
export type TripBookingItem = TripSection["bookings"][number];
export type TripNote = TripSection["notes"][number];
export type TripPlace = TripDocument["places"][number];
export type TripAccommodation = TripDocument["accommodations"][number];
export type TripDrivingPlan = TripDocument["drivingPlans"][number];
export type TripDrivingStop = TripDrivingPlan["stops"][number];
export type TripCarRental = TripDocument["carRentals"][number];
export type TripRentalEnd = TripCarRental["pickUp"];
export type TripTodoCategory = TripDocument["todoCategories"][number];
export type TripTodo = TripDocument["todos"][number];
export type TripResource = TripDocument["resources"][number];
export type TripSensitive = TripDocument["sensitive"][number];
export type TripTravelWindow = NonNullable<TripDocument["travelWindow"]>;
export type TripStatus = z.output<typeof tripStatusSchema>;
export type DayDetails = TripSection["details"];
export type LocalDateTime = z.output<typeof localDateTimeSchema>;

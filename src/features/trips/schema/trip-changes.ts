import { z } from "zod";

import { TRIP_DOCUMENT_LIMITS as LIMITS, TEXT_LIMITS } from "./limits";
import {
  bookingStatusSchema,
  coordinateSourceSchema,
  dayDetailsSchema,
  httpUrl,
  httpsUrl,
  itemPrioritySchema,
  itemStateSchema,
  itemTypeSchema,
  linkListSchema,
  localDateSchema,
  localTimeSchema,
  nonBlank,
  noteKindSchema,
  overnightKindSchema,
  paceSchema,
  placeKindSchema,
  resourceKindSchema,
  sensitiveSchema,
  text,
  timeZoneSchema,
  todoStatusSchema,
  tripCountriesSchema,
  tripStatusSchema,
  visibilitySchema,
} from "./trip-document";

/**
 * Typed edits to one trip: the only way the Plan editor (and later MCP)
 * changes trip content. Each entity lists its editable fields; anything else
 * is rejected. This is the client-safe contract: how a field is stored is
 * the server's business (`server/persistence/change-columns.ts`).
 *
 * Optional fields accept null to clear them. `create` needs the entity's
 * required fields, always including `sortOrder`, so the order the editor
 * shows is the order stored (the database breaks ties arbitrarily); `update` sends only what changed; update and delete may
 * carry the record's `expectedVersion` to detect concurrent edits. To-do
 * status is not edited here: see `todoStatusChangeSchema`.
 */

const id = z.uuid();
const sortOrder = z.int().min(0).max(100_000);
const optionalId = id.nullable();
const optionalText = (max: number) => text(max).nullable();
const optionalDate = localDateSchema.nullable();

type EntitySpec = {
  fields: Record<string, z.ZodType>,
  required: readonly string[]
};

export const TRIP_CHANGE_ENTITIES = {
  place: {
    fields: {
      address: optionalText(TEXT_LIMITS.location),
      coordinateSource: coordinateSourceSchema.nullable(),
      googlePlaceId: optionalText(TEXT_LIMITS.medium),
      kind: placeKindSchema,
      lat: z.number().min(-90).max(90)
        .nullable(),
      links: linkListSchema,
      lng: z.number().min(-180).max(180)
        .nullable(),
      locality: optionalText(TEXT_LIMITS.label),
      mapsUrl: httpsUrl.nullable(),
      mealTypes: z.array(nonBlank(TEXT_LIMITS.short)).max(LIMITS.mealTypes),
      name: nonBlank(TEXT_LIMITS.title),
      notes: optionalText(TEXT_LIMITS.note),
      sortOrder,
    },
    required: ["name", "sortOrder"],
  },
  accommodation: {
    fields: {
      address: optionalText(TEXT_LIMITS.location),
      area: optionalText(TEXT_LIMITS.label),
      breakfast: optionalText(TEXT_LIMITS.medium),
      checkIn: optionalDate,
      checkInWindow: optionalText(TEXT_LIMITS.short),
      checkOut: optionalDate,
      checkOutWindow: optionalText(TEXT_LIMITS.short),
      facilities: optionalText(TEXT_LIMITS.long),
      freeCancellationUntil: optionalDate,
      kitchen: optionalText(TEXT_LIMITS.medium),
      links: linkListSchema,
      name: nonBlank(TEXT_LIMITS.title),
      note: optionalText(TEXT_LIMITS.note),
      parking: optionalText(500),
      placeId: optionalId,
      reservationUrl: httpUrl.nullable(),
      sortOrder,
      status: bookingStatusSchema.nullable(),
      statusNote: optionalText(500),
    },
    required: ["name", "sortOrder"],
  },
  drivingPlan: {
    fields: {
      destinationPlaceId: optionalId,
      destinationText: optionalText(TEXT_LIMITS.medium),
      distance: optionalText(TEXT_LIMITS.short),
      estimatedTravel: optionalText(TEXT_LIMITS.short),
      links: linkListSchema,
      notes: optionalText(TEXT_LIMITS.note),
      originPlaceId: optionalId,
      originText: optionalText(TEXT_LIMITS.medium),
      routePolyline: optionalText(TEXT_LIMITS.polyline),
      sortOrder,
      title: nonBlank(TEXT_LIMITS.title),
    },
    required: ["title", "sortOrder"],
  },
  drivingStop: {
    fields: {
      label: nonBlank(TEXT_LIMITS.medium),
      optional: z.boolean(),
      parkingTip: optionalText(TEXT_LIMITS.long),
      placeId: optionalId,
      planId: id,
      sortOrder,
    },
    required: ["planId", "label", "sortOrder"],
  },
  carRental: {
    fields: {
      company: nonBlank(TEXT_LIMITS.title),
      dropOffDate: localDateSchema,
      dropOffLocation: optionalText(TEXT_LIMITS.location),
      dropOffPlaceId: optionalId,
      dropOffTime: localTimeSchema.nullable(),
      links: linkListSchema,
      notes: optionalText(TEXT_LIMITS.note),
      pickUpDate: localDateSchema,
      pickUpLocation: optionalText(TEXT_LIMITS.location),
      pickUpPlaceId: optionalId,
      pickUpTime: localTimeSchema.nullable(),
      reservationUrl: httpUrl.nullable(),
      sortOrder,
      status: bookingStatusSchema.nullable(),
      vehicle: optionalText(TEXT_LIMITS.short),
    },
    required: ["company", "pickUpDate", "dropOffDate", "sortOrder"],
  },
  section: {
    fields: {
      accommodationId: optionalId,
      bookingNote: optionalText(TEXT_LIMITS.note),
      date: optionalDate,
      details: dayDetailsSchema,
      drivingPlanId: optionalId,
      overnightKind: overnightKindSchema.nullable(),
      overnightLabel: optionalText(TEXT_LIMITS.title),
      pace: paceSchema.nullable(),
      parkingPlaceId: optionalId,
      rhythmNote: optionalText(500),
      sortOrder,
      start: optionalText(TEXT_LIMITS.title),
      summary: optionalText(TEXT_LIMITS.note),
      themeTag: optionalText(60),
      timeZone: timeZoneSchema.nullable(),
      title: nonBlank(TEXT_LIMITS.title),
      travel: optionalText(TEXT_LIMITS.title),
    },
    required: ["title", "sortOrder"],
  },
  item: {
    fields: {
      accommodationId: optionalId,
      description: optionalText(TEXT_LIMITS.note),
      drivingPlanId: optionalId,
      endDate: optionalDate,
      endTime: localTimeSchema.nullable(),
      endTimeZone: timeZoneSchema.nullable(),
      googlePlaceId: optionalText(TEXT_LIMITS.medium),
      links: linkListSchema,
      location: optionalText(TEXT_LIMITS.location),
      priority: itemPrioritySchema.nullable(),
      sectionId: id,
      sortOrder,
      startDate: optionalDate,
      startTime: localTimeSchema.nullable(),
      startTimeZone: timeZoneSchema.nullable(),
      state: itemStateSchema,
      timeLabel: optionalText(TEXT_LIMITS.short),
      title: nonBlank(TEXT_LIMITS.itemTitle),
      type: itemTypeSchema,
    },
    required: ["sectionId", "type", "title", "sortOrder"],
  },
  bookingItem: {
    fields: {
      detail: optionalText(2000),
      link: httpUrl.nullable(),
      name: nonBlank(TEXT_LIMITS.itemTitle),
      sectionId: id,
      sortOrder,
      status: bookingStatusSchema,
    },
    required: ["sectionId", "name", "sortOrder"],
  },
  todoCategory: {
    fields: {
      sortOrder,
      subtitle: optionalText(TEXT_LIMITS.medium),
      title: nonBlank(TEXT_LIMITS.title),
      urgent: z.boolean(),
    },
    required: ["title", "sortOrder"],
  },
  todo: {
    fields: {
      categoryId: optionalId,
      details: optionalText(TEXT_LIMITS.note),
      dueDate: optionalDate,
      sectionId: optionalId,
      sortOrder,
      title: nonBlank(TEXT_LIMITS.todoTitle),
      visibility: visibilitySchema,
    },
    required: ["title", "sortOrder"],
  },
  note: {
    fields: {
      itemId: optionalId,
      kind: noteKindSchema,
      sectionId: optionalId,
      sortOrder,
      text: nonBlank(TEXT_LIMITS.noteText),
      visibility: visibilitySchema,
    },
    required: ["text", "sortOrder"],
  },
  resource: {
    fields: {
      description: optionalText(TEXT_LIMITS.long),
      kind: resourceKindSchema,
      sortOrder,
      title: nonBlank(TEXT_LIMITS.title),
      url: httpsUrl,
      visibility: visibilitySchema,
    },
    required: ["title", "url", "sortOrder"],
  },
} as const satisfies Record<string, EntitySpec>;

export type TripChangeEntity = keyof typeof TRIP_CHANGE_ENTITIES;

/** Trip-level fields. Dates change only through the date-range flow. */
export const TRIP_FIELDS = {
  countries: tripCountriesSchema,
  rentsCar: z.boolean(),
  slug: z.string().min(1).max(TEXT_LIMITS.slug)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  status: tripStatusSchema,
  summary: optionalText(TEXT_LIMITS.note),
  timeZone: timeZoneSchema,
  title: nonBlank(TEXT_LIMITS.title),
} as const satisfies Record<string, z.ZodType>;

/** What a private detail can be attached to; at most one is set, none means trip-wide. */
export const PRIVATE_DETAIL_TARGETS = [
  "accommodationId", "bookingItemId", "carRentalId", "drivingPlanId", "itemId", "placeId", "sectionId",
] as const;

export type PrivateDetailTarget = (typeof PRIVATE_DETAIL_TARGETS)[number];

const version = z.int().positive().optional();
const noFields = { message: "No fields to update" };

function entityChangeSchemas<E extends TripChangeEntity>(entity: E) {
  const spec: EntitySpec = TRIP_CHANGE_ENTITIES[entity];
  const all = z.strictObject(spec.fields).partial();
  const required = Object.fromEntries(spec.required.map((name) => [name, true])) as Record<string, true>;

  return [
    z.strictObject({ entity: z.literal(entity), fields: all.required(required), id, op: z.literal("create") }),
    z.strictObject({
      entity: z.literal(entity),
      expectedVersion: version,
      fields: all.refine((value) => Object.keys(value).length > 0, noFields),
      id,
      op: z.literal("update"),
    }),
    z.strictObject({ entity: z.literal(entity), expectedVersion: version, id, op: z.literal("delete") }),
  ] as const;
}

const privateDetailFields = z.strictObject({
  category: z.enum(["price", "personal", "booking_reference", "private_note", "budget_settings"]),
  fields: z.record(z.string(), z.unknown()),
  sortOrder,
  ...Object.fromEntries(PRIVATE_DETAIL_TARGETS.map((name) => [name, optionalId.optional()])) as
    Record<PrivateDetailTarget, z.ZodOptional<typeof optionalId>>,
}).superRefine((value, context) => {
  const targets = PRIVATE_DETAIL_TARGETS.filter((name) => value[name]);

  if (targets.length > 1) {
    context.addIssue({ code: "custom", message: "At most one target", path: [targets[1]] });
  }

  // Same per-category field rules as Trip JSON.
  const checked = sensitiveSchema.safeParse({ category: value.category, fields: value.fields, id: "00000000-0000-4000-8000-000000000000" });

  if (!checked.success) {
    for (const issue of checked.error.issues) {
      context.addIssue({ code: "custom", message: "Invalid private detail fields", path: issue.path });
    }
  }
});

export type PrivateDetailFields = z.infer<typeof privateDetailFields>;

export const tripChangeSchema = z.union([
  ...(Object.keys(TRIP_CHANGE_ENTITIES) as TripChangeEntity[]).flatMap((entity) => entityChangeSchemas(entity)),
  z.strictObject({
    entity: z.literal("trip"),
    fields: z.strictObject(TRIP_FIELDS).partial()
      .refine((value) => Object.keys(value).length > 0, noFields),
    op: z.literal("update"),
  }),
  z.strictObject({
    entity: z.literal("itemPlace"),
    itemId: id,
    op: z.literal("link"),
    placeId: id,
    sortOrder: sortOrder.optional(),
  }),
  z.strictObject({ entity: z.literal("itemPlace"), itemId: id, op: z.literal("unlink"), placeId: id }),
  // A day's weather places: linking an already linked place re-orders it.
  z.strictObject({
    entity: z.literal("sectionWeatherPlace"),
    op: z.literal("link"),
    placeId: id,
    sectionId: id,
    sortOrder: sortOrder.optional(),
  }),
  z.strictObject({ entity: z.literal("sectionWeatherPlace"), op: z.literal("unlink"), placeId: id, sectionId: id }),
  z.strictObject({ entity: z.literal("privateDetail"), fields: privateDetailFields, id, op: z.literal("create") }),
  z.strictObject({
    entity: z.literal("privateDetail"),
    expectedVersion: version,
    fields: privateDetailFields,
    id,
    op: z.literal("update"),
  }),
  z.strictObject({ entity: z.literal("privateDetail"), expectedVersion: version, id, op: z.literal("delete") }),
]);

export type TripChange = z.infer<typeof tripChangeSchema>;

export const MAX_CHANGES_PER_SET = 500;

export const tripChangeSetSchema = z.strictObject({
  /** The trip revision the edit was built from; null skips the check (single-record edits). */
  expectedRevision: z.int().positive().nullable(),
  changes: z.array(tripChangeSchema).min(1).max(MAX_CHANGES_PER_SET),
});

export type TripChangeSet = z.infer<typeof tripChangeSetSchema>;

/** The one write Travel mode makes; handled by `trip_set_todo_status`. */
export const todoStatusChangeSchema = z.strictObject({
  status: todoStatusSchema,
});

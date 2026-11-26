import { z } from "zod";

import { TEXT_LIMITS, TRIP_DOCUMENT_LIMITS } from "./limits";
import {
  nonBlank, timeZoneSchema, travelWindowSchema, tripCountriesSchema
} from "./trip-document";

/**
 * Request bodies of the trip API, shared by route handlers and the browser
 * service. Every create-like request carries an operation key the client
 * generates once per attempt, so a retried or double-submitted request
 * returns the trip the first one created.
 */
const operationKey = z.uuid();
const revision = z.int().positive();

export const createTripRequestSchema = z.strictObject({
  countries: tripCountriesSchema.optional(),
  operationKey,
  /** Whether the travellers rent a car; false when omitted. */
  rentsCar: z.boolean().optional(),
  timeZone: timeZoneSchema.optional(),
  title: nonBlank(TEXT_LIMITS.title),
  travelWindow: travelWindowSchema.optional(),
});

/** The raw Trip JSON text, exactly as in the file, so the server checks its size and shape itself. */
export const importPreviewRequestSchema = z.strictObject({
  document: z.string().max(TRIP_DOCUMENT_LIMITS.maxBytes),
});

export const importConfirmRequestSchema = importPreviewRequestSchema.extend({ operationKey });

/** Replaces an existing trip's content with the file's, at the revision the person confirmed. */
export const importIntoTripRequestSchema = importPreviewRequestSchema.extend({ expectedRevision: revision });

export const duplicateTripRequestSchema = z.strictObject({
  operationKey,
  title: nonBlank(TEXT_LIMITS.title),
});

/** The new window: exact dates, a month, or none. */
export const dateRangePreviewRequestSchema = z.strictObject({
  window: travelWindowSchema.nullable(),
});

export const dateRangeConfirmRequestSchema = dateRangePreviewRequestSchema.extend({
  expectedRevision: revision,
});

export const deleteTripRequestSchema = z.strictObject({
  expectedRevision: revision,
});

/** At most this long, like the database's check. */
export const SNAPSHOT_NAME_MAX = 80;

export const saveSnapshotRequestSchema = z.strictObject({
  name: z.string().trim().max(SNAPSHOT_NAME_MAX)
    .optional(),
});

export const restoreSnapshotRequestSchema = z.strictObject({
  expectedRevision: revision,
});

/**
 * Place lookups (Google, through the server). Each suggestion request is
 * billed, so short input is refused here as well as held back in the browser.
 */
const mapPosition = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
const googlePlaceId = z.string().regex(/^[\w-]{10,300}$/);

export const PLACE_SEARCH_MIN_LENGTH = 3;
export const PLACE_SEARCH_MAX_LENGTH = 120;
/** How many places one "find" request looks up; the browser sends more in turns. */
export const PLACES_FIND_BATCH = 10;

export const placeSuggestRequestSchema = z.strictObject({
  near: mapPosition.optional(),
  /** One per search, so Google prices the search as a session. */
  sessionToken: z.uuid(),
  text: z.string().trim().min(PLACE_SEARCH_MIN_LENGTH)
    .max(PLACE_SEARCH_MAX_LENGTH),
});

export const placeLocateRequestSchema = z.strictObject({
  googlePlaceId,
  sessionToken: z.uuid().optional(),
});

/**
 * Something of the trip's own to find, by id: a place without a location, or
 * a record that names one but has no place (a hotel, a drive's stop, start or
 * end, a timeline entry). The server reads what to search for from the trip.
 */
const placeFindTargetSchema = z.discriminatedUnion("type", [
  z.strictObject({ placeId: z.uuid(), type: z.literal("place") }),
  z.strictObject({ accommodationId: z.uuid(), type: z.literal("stay") }),
  z.strictObject({ stopId: z.uuid(), type: z.literal("stop") }),
  z.strictObject({ drivingPlanId: z.uuid(), end: z.enum(["origin", "destination"]), type: z.literal("routeEnd") }),
  z.strictObject({ itemId: z.uuid(), type: z.literal("item") }),
]);

export const placesFindRequestSchema = z.strictObject({
  targets: z.array(placeFindTargetSchema).min(1)
    .max(PLACES_FIND_BATCH),
});

export type PlaceFindTarget = z.infer<typeof placeFindTargetSchema>;

export type PlaceSuggestRequest = z.infer<typeof placeSuggestRequestSchema>;
export type PlaceLocateRequest = z.infer<typeof placeLocateRequestSchema>;
export type PlacesFindRequest = z.infer<typeof placesFindRequestSchema>;
export type CreateTripRequest = z.infer<typeof createTripRequestSchema>;
export type SaveSnapshotRequest = z.infer<typeof saveSnapshotRequestSchema>;
export type RestoreSnapshotRequest = z.infer<typeof restoreSnapshotRequestSchema>;
export type ImportConfirmRequest = z.infer<typeof importConfirmRequestSchema>;
export type ImportIntoTripRequest = z.infer<typeof importIntoTripRequestSchema>;
export type DuplicateTripRequest = z.infer<typeof duplicateTripRequestSchema>;
export type DateRangePreviewRequest = z.infer<typeof dateRangePreviewRequestSchema>;
export type DateRangeConfirmRequest = z.infer<typeof dateRangeConfirmRequestSchema>;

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

export type CreateTripRequest = z.infer<typeof createTripRequestSchema>;
export type SaveSnapshotRequest = z.infer<typeof saveSnapshotRequestSchema>;
export type RestoreSnapshotRequest = z.infer<typeof restoreSnapshotRequestSchema>;
export type ImportConfirmRequest = z.infer<typeof importConfirmRequestSchema>;
export type ImportIntoTripRequest = z.infer<typeof importIntoTripRequestSchema>;
export type DuplicateTripRequest = z.infer<typeof duplicateTripRequestSchema>;
export type DateRangePreviewRequest = z.infer<typeof dateRangePreviewRequestSchema>;
export type DateRangeConfirmRequest = z.infer<typeof dateRangeConfirmRequestSchema>;

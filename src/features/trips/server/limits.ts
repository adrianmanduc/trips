import "server-only";

import { TRIP_DOCUMENT_LIMITS } from "../schema/limits";

/** A Trip JSON file travels as a JSON string, so escaping can grow it; allow headroom. */
export const IMPORT_MAX_BODY_BYTES = Math.ceil(TRIP_DOCUMENT_LIMITS.maxBytes * 1.5);

/** A large change set (e.g. reordering a long trip) still fits comfortably. */
export const CHANGES_MAX_BODY_BYTES = 1024 * 1024;

import "server-only";

import type { LocatedPlace, PlaceSuggestion } from "../types";

/**
 * Looking places up with Google's Places API (New), from the server only.
 *
 * Cost is the design constraint. Google bills by the fields a request asks
 * for, so every request names its fields from `PLACES_FIELD_MASKS` and
 * nothing else builds one:
 *
 * - `find` asks a text search for place ids only, which Google doesn't charge.
 * - `locate` asks Place Details for the id, coordinates and address, the
 *   cheapest paid tier ("Essentials"). The place's name is deliberately not
 *   requested: `displayName` moves the call to a dearer tier ("Pro"), and
 *   ending a search session on one bills the dearest. The name comes from
 *   the trip, or from the suggestion the person picked.
 * - `suggest` is Autocomplete, billed per request, so callers wait for a
 *   pause in typing (see `MIN_SUGGEST_LENGTH`).
 *
 * The key (`GOOGLE_MAPS_PLACES_SERVER_KEY`) is restricted to this API and
 * never leaves the server. Google's terms let coordinates be kept for 30 days
 * at most; place ids may be kept for good.
 */
export const PLACES_FIELD_MASKS = {
  find: "places.id",
  locate: "id,location,formattedAddress",
  suggest: [
    "suggestions.placePrediction.placeId",
    "suggestions.placePrediction.structuredFormat.mainText.text",
    "suggestions.placePrediction.structuredFormat.secondaryText.text",
  ].join(","),
} as const;

/** Shorter input is not sent: every request is billed, and two letters find nothing useful. */
export const MIN_SUGGEST_LENGTH = 3;

const BASE_URL = "https://places.googleapis.com/v1";
const TIMEOUT_MS = 8000;
const MAX_SUGGESTIONS = 5;
/** Google accepts at most 15 region codes. */
const MAX_REGIONS = 15;
const PLACE_ID = /^[\w-]{10,300}$/;

type PlacePosition = LocatedPlace["position"];

/**
 * `unavailable`: lookups are not set up, or Google refused or failed (a spent
 * quota included). `limit`: the application's own cap was reached, so Google
 * was not called. The message never carries Google's own text, which can
 * name the project.
 */
export class PlacesLookupError extends Error {
  constructor(public readonly reason: "not_configured" | "refused" | "failed" | "limit") {
    super(`Place lookup ${reason}`);
    this.name = "PlacesLookupError";
  }
}

export type PlacesLookup = {
  suggest: (input: {
    text: string,
    /** One per search: Google prices a session's requests together. */
    sessionToken: string,
    /** The trip's countries (ISO 3166-1 alpha-2); suggestions stay inside them. */
    countries: string[],
    /** Suggestions near here come first. */
    near?: PlacePosition
  }) => Promise<PlaceSuggestion[]>,
  locate: (googlePlaceId: string, sessionToken?: string) => Promise<LocatedPlace | null>,
  /** The id of the best match for a text search, or null. */
  find: (text: string, country?: string) => Promise<string | null>
};

/** Whether a key for lookups is set. The key itself is read here and nowhere else. */
export const placesLookupConfigured = (): boolean => Boolean(process.env.GOOGLE_MAPS_PLACES_SERVER_KEY);

type Fetch = typeof fetch;

/** The kinds of request, as they are counted (see `usage.ts`). */
export type PlacesRequestKind = "place_find" | "place_locate" | "place_suggest";

/**
 * Counts one request before it is sent; false refuses it. Required, so no
 * lookup can be made that is not counted against the application's caps.
 */
export type PlacesClaim = (kind: PlacesRequestKind) => Promise<boolean>;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value.trim() : undefined);

function positionOf(value: unknown): PlacePosition | null {
  if (!isRecord(value)) {
    return null;
  }

  const { latitude, longitude } = value;

  return typeof latitude === "number" && typeof longitude === "number"
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? { lat: latitude, lng: longitude }
    : null;
}

/**
 * `apiKey` defaults to the environment's; `fetcher` is injected by tests.
 * Without a key every call fails as `not_configured`. Every request to
 * Google is claimed first (`claim`); a refused claim fails as `limit` and
 * nothing is sent.
 */
export function createPlacesLookup({
  apiKey = process.env.GOOGLE_MAPS_PLACES_SERVER_KEY,
  claim,
  fetcher = fetch,
}: { claim: PlacesClaim, apiKey?: string, fetcher?: Fetch }): PlacesLookup {
  async function call(kind: PlacesRequestKind, path: string, fieldMask: string, body?: unknown): Promise<unknown> {
    if (!apiKey) {
      throw new PlacesLookupError("not_configured");
    }

    // Counted before it is sent, so a request that fails or times out is counted too.
    if (!await claim(kind)) {
      throw new PlacesLookupError("limit");
    }

    let response: Response;

    try {
      response = await fetcher(`${BASE_URL}${path}`, {
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          // The key travels in a header, never in a URL, so it is in no log line.
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": fieldMask,
        },
        method: body === undefined ? "GET" : "POST",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new PlacesLookupError("failed");
    }

    // 404: Google knows no such place. 400: it won't take what was asked for, which for a lookup by id is
    // an id that isn't one (typed by hand, or from an old file). Either way: nothing found, not a failure.
    if (response.status === 404 || response.status === 400) {
      return null;
    }

    if (!response.ok) {
      // 403: the key or the API is refused; 429: the quota is spent.
      throw new PlacesLookupError(response.status === 403 || response.status === 429 ? "refused" : "failed");
    }

    try {
      return await response.json() as unknown;
    } catch {
      throw new PlacesLookupError("failed");
    }
  }

  return {
    async find(query, country) {
      const body = await call("place_find", "/places:searchText", PLACES_FIELD_MASKS.find, {
        pageSize: 1,
        textQuery: query,
        ...(country ? { regionCode: country } : {}),
      });
      const first = isRecord(body) && Array.isArray(body.places) ? body.places[0] as unknown : undefined;

      return (isRecord(first) && text(first.id)) || null;
    },

    async locate(googlePlaceId, sessionToken) {
      if (!PLACE_ID.test(googlePlaceId)) {
        return null;
      }

      const query = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : "";
      const body = await call("place_locate", `/places/${encodeURIComponent(googlePlaceId)}${query}`, PLACES_FIELD_MASKS.locate);
      const position = isRecord(body) ? positionOf(body.location) : null;

      return isRecord(body) && position
        // Google may answer with a newer id for the same place; that one is kept.
        ? { address: text(body.formattedAddress), googlePlaceId: text(body.id) ?? googlePlaceId, position }
        : null;
    },

    async suggest({
      countries, near, sessionToken, text: input,
    }) {
      if (input.trim().length < MIN_SUGGEST_LENGTH) {
        return [];
      }

      const body = await call("place_suggest", "/places:autocomplete", PLACES_FIELD_MASKS.suggest, {
        input: input.trim(),
        sessionToken,
        ...(countries.length > 0 && countries.length <= MAX_REGIONS ? { includedRegionCodes: countries } : {}),
        ...(near ? { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50_000 } } } : {}),
      });
      const suggestions = isRecord(body) && Array.isArray(body.suggestions) ? body.suggestions as unknown[] : [];

      return suggestions.flatMap((suggestion): PlaceSuggestion[] => {
        const prediction = isRecord(suggestion) ? suggestion.placePrediction : undefined;
        const format = isRecord(prediction) ? prediction.structuredFormat : undefined;
        const googlePlaceId = isRecord(prediction) ? text(prediction.placeId) : undefined;
        const name = isRecord(format) && isRecord(format.mainText) ? text(format.mainText.text) : undefined;
        const detail = isRecord(format) && isRecord(format.secondaryText) ? text(format.secondaryText.text) : undefined;

        return googlePlaceId && name ? [{ googlePlaceId, name, ...(detail ? { detail } : {}) }] : [];
      }).slice(0, MAX_SUGGESTIONS);
    },
  };
}

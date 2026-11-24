import { parseMapsUrl } from "../maps-url";

import { isHttpsUrl } from "./record-changes";

import type { TripChange } from "../../schema/trip-changes";
import type { TripPlace } from "../../schema/trip-document";

/** A place created inside an edit sheet, saved in the same change set as the record that uses it. */
export type NewPlace = {
  id: string,
  name: string,
  kind: TripPlace["kind"],
  locality?: string,
  /** An https Google Maps link; its coordinates and place id are kept when it carries them. */
  mapsUrl?: string
};

/** The create changes for places added in a sheet, numbered after the trip's existing places. */
export function newPlaceChanges(places: NewPlace[], existingCount: number): TripChange[] {
  return places.map((place, index): TripChange => {
    const mapsUrl = place.mapsUrl?.trim();
    const info = mapsUrl ? parseMapsUrl(mapsUrl) : {};

    return {
      entity: "place",
      fields: {
        kind: place.kind,
        name: place.name.trim(),
        sortOrder: existingCount + index,
        ...(place.locality?.trim() ? { locality: place.locality.trim() } : {}),
        ...(mapsUrl && isHttpsUrl(mapsUrl) ? { mapsUrl } : {}),
        ...(info.coordinates ? { coordinateSource: "maps_url", lat: info.coordinates.lat, lng: info.coordinates.lng } : {}),
        ...(info.googlePlaceId ? { googlePlaceId: info.googlePlaceId } : {}),
      },
      id: place.id,
      op: "create",
    } as TripChange;
  });
}

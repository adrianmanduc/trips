import "server-only";

import { appConfig } from "@/config";

import { placesLookupConfigured } from "./places-lookup";

import type { MapSettings } from "../components/map/map-settings";
import type { MapAccess } from "../types";

/**
 * The Google browser key and Map ID, or null when maps are not set up. The
 * key has to reach the browser to draw a map, but only an authorised
 * viewer's, only when a map is about to be shown, and only after the load
 * was counted: the trip service's `openMap` is the one way out. The
 * variables are deliberately not `NEXT_PUBLIC_`, so the key is in no script
 * file and in no page.
 */
export function getMapAccess(): MapAccess | null {
  const apiKey = process.env.GOOGLE_MAPS_BROWSER_KEY;
  const mapId = process.env.GOOGLE_MAP_ID;

  return appConfig.maps.provider === "google" && apiKey && mapId ? { google: { apiKey, mapId }, provider: "google" } : null;
}

/**
 * What a trip page is told about maps, or null when they are not set up:
 * that there is one, where to ask for it and whether it waits to be asked
 * for. No key: see `getMapAccess`.
 */
export function getMapSettings({ accessPath, onDemand }: Pick<MapSettings, "accessPath" | "onDemand">): MapSettings | null {
  return getMapAccess() ? { accessPath, lookups: placesLookupConfigured(), onDemand, provider: "google" } : null;
}

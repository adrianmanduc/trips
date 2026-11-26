import "server-only";

import { appConfig } from "@/config";

import type { MapSettings } from "../components/map/map-settings";

/**
 * The map settings a trip page hands to the browser, or null when maps are
 * not set up. The Google browser key has to reach the browser to draw a map,
 * but only an authorised viewer's: a trip layout calls this after it has
 * resolved the member or the share link's unlocked session, never before.
 * The variables are deliberately not `NEXT_PUBLIC_`, so the key is in no
 * script file and on no public page (the share gate, sign-in, the home page).
 */
export function getMapSettings(): MapSettings | null {
  const apiKey = process.env.GOOGLE_MAPS_BROWSER_KEY;
  const mapId = process.env.GOOGLE_MAP_ID;

  return appConfig.maps.provider === "google" && apiKey && mapId ? { google: { apiKey, mapId }, provider: "google" } : null;
}

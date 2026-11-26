"use client";

import { createContext, useContext } from "react";

import type { ReactNode } from "react";

/**
 * What the configured map provider needs in the browser. It comes from the
 * server with an authorised viewer's trip pages (`getMapSettings`), never
 * from the public build: see `server/map-settings.ts`.
 */
export type MapSettings = {
  provider: "google",
  google: {
    /** Browser key, restricted to this site and the Maps JavaScript API. */
    apiKey: string,
    /** Map ID (JavaScript, vector); the custom markers need one. */
    mapId: string
  }
};

const MapSettingsContext = createContext<MapSettings | null>(null);

export function MapSettingsProvider({ children, value }: { value: MapSettings | null, children: ReactNode }) {
  return <MapSettingsContext.Provider value={value}>{children}</MapSettingsContext.Provider>;
}

/** The map settings for this trip page; null when maps are not set up. */
export function useMapSettings(): MapSettings | null {
  return useContext(MapSettingsContext);
}

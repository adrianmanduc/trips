"use client";

import { createContext, useContext } from "react";

import type { MapAccess } from "../../types";
import type { ReactNode } from "react";

/**
 * What a trip page knows about maps. It comes from the server with an
 * authorised viewer's trip pages (`getMapSettings`) and holds no key: the
 * key is asked for when a map is about to be shown (`accessPath`), where the
 * server counts the load against the application's caps first.
 */
export type MapSettings = {
  provider: "google",
  /** Where the browser asks (POST) for what the provider needs to draw the map. */
  accessPath: string,
  /** The map waits for the viewer to ask for it ("Show map"); false: it is shown with the page. */
  onDemand: boolean,
  /** Places can be looked up (the server holds a key for it; that key never comes here). */
  lookups: boolean
};

const MapSettingsContext = createContext<MapSettings | null>(null);

export function MapSettingsProvider({ children, value }: { value: MapSettings | null, children: ReactNode }) {
  return <MapSettingsContext.Provider value={value}>{children}</MapSettingsContext.Provider>;
}

/** The map settings for this trip page; null when maps are not set up. */
export function useMapSettings(): MapSettings | null {
  return useContext(MapSettingsContext);
}

const MapAccessContext = createContext<MapAccess | null>(null);

/** Around a map canvas: what the server handed out for drawing it (see `useOpenMap`). */
export function MapAccessProvider({ children, value }: { value: MapAccess, children: ReactNode }) {
  return <MapAccessContext.Provider value={value}>{children}</MapAccessContext.Provider>;
}

/** The provider's key and settings for the map being drawn; null outside a `MapAccessProvider`. */
export function useMapAccess(): MapAccess | null {
  return useContext(MapAccessContext);
}

import type { MapPosition } from "../../domain/map-features";
import type { ReactNode } from "react";

/**
 * The contract between the trip map and whichever map library draws it.
 *
 * Everything the app decides (which places, their pins, colours, numbers,
 * the legend, the place card) lives outside this boundary and is passed in
 * as plain data and ready-made React content. An adapter only has to: show a
 * base map in the given theme, put each marker's `content` at its position,
 * draw each route, fit the view to them, and report clicks.
 *
 * To change provider: write another adapter with these props (for example
 * `maplibre/maplibre-map-canvas.tsx`), add it to `CANVASES` in
 * `trip-map-canvas.tsx`, add its settings to `MapSettings` (`map-settings.tsx`,
 * filled on the server by `getMapSettings`) and switch
 * `appConfig.maps.provider`. Nothing else imports a map library: the Google
 * one is only imported under `google/`.
 */
export type MapCanvasMarker = {
  id: string,
  position: MapPosition,
  /** The marker's accessible name. */
  label: string,
  /** Higher draws on top. */
  zIndex: number,
  /** The pin, centred on the position. */
  content: ReactNode
};

export type MapCanvasRoute = {
  id: string,
  /** The points to join when there is no stored road route. */
  path: MapPosition[],
  /** A stored road route (encoded polyline algorithm format); drawn instead of `path`. */
  encodedPolyline: string | null,
  /** Day colour 1 … DAY_COLOR_COUNT (the `--day-N` CSS variable), or null for neutral. */
  color: number | null,
  /** A straight-line stand-in for a road route. */
  dashed: boolean
};

export type MapCanvasProps = {
  markers: MapCanvasMarker[],
  routes: MapCanvasRoute[],
  theme: "light" | "dark",
  /** The view is fitted to the markers again whenever this changes (a new filter, not a selection). */
  fitKey: string,
  onMarkerClick: (id: string) => void,
  /** A click on the map itself, away from any marker. */
  onBackgroundClick: () => void,
  /** The map could not load (no connection, a refused key, a spent quota). */
  onUnavailable: () => void
};

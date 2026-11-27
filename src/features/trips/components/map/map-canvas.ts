import type { MapPosition } from "../../domain/map-features";
import type { ReactNode, RefObject } from "react";

/**
 * The contract between the trip map and whichever map library draws it.
 *
 * Everything the app decides (which places, their pins, colours, numbers,
 * the legend, the place card) lives outside this boundary and is passed in
 * as plain data and ready-made React content. An adapter only has to: show a
 * base map in the given theme, put each marker's `content` at its position,
 * draw each route, fit the view to them, report clicks (with the markers
 * drawn on top of the clicked one), keep the chosen marker out from under
 * the overlay, and let a `draggable` marker be dragged to a new position.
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
  content: ReactNode,
  /** The person can drag it; where they drop it is reported by `onMarkerDragEnd`. */
  draggable?: boolean,
  /** The day colours the pin wears; a cluster of pins of one colour wears it too. */
  colors?: number[],
  /** False: drawn, but left out when the view is fitted (unless every marker is). Default true. */
  fit?: boolean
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
  dashed: boolean,
  /** A flight: drawn as a dotted arc along the earth's curve, so it never reads as a road. Default a drive. */
  kind?: "drive" | "flight"
};

/**
 * Why a map can't be shown. `failed`: it didn't load (no connection), which
 * may pass, so the page can offer to try again. `refused`: the provider
 * turned the key down or its quota is spent, which fails again at once.
 */
export type MapUnavailableReason = "failed" | "refused";

export type MapCanvasProps = {
  /** Names this map among several on one page (the trip map, a day's map); one map needs none. */
  mapKey?: string,
  /**
   * Zoomed out, markers that would cover one another are drawn as one cluster with their count; a click zooms in
   * until they part. The chosen marker and a draggable one always stand alone.
   */
  markers: MapCanvasMarker[],
  routes: MapCanvasRoute[],
  theme: "light" | "dark",
  /**
   * The view is fitted to the markers when the map first shows them and again
   * whenever this changes. It names what the person asked to see (a filter),
   * never the data: a marker added, moved or removed must not move the view
   * they have panned and zoomed to. The one exception is a map that had no
   * markers: it is fitted when the first ones arrive.
   */
  fitKey: string,
  /**
   * A spot to bring into view, close up, when it changes: where a search
   * found a place. Unlike `fitKey` this is the person asking to go there.
   */
  focus?: MapPosition | null,
  /** The chosen marker, if any. The view moves when it would sit under `overlay`. */
  selectedId: string | null,
  /** What the page draws over the map for the chosen marker (the place card). */
  overlay: RefObject<HTMLElement | null>,
  /**
   * A click on a marker. `stackedIds` are the other markers drawn so close to
   * it at this zoom that they overlap, which only the page can offer a way to.
   */
  onMarkerClick: (id: string, stackedIds: string[]) => void,
  /** A click on the map itself, away from any marker, and where on the map it was. */
  onBackgroundClick: (position: MapPosition) => void,
  /** A `draggable` marker was dropped. The page decides whether it stays there: the marker is drawn where `markers` says. */
  onMarkerDragEnd?: (id: string, position: MapPosition) => void,
  /** The map can't be shown (no connection, a refused key, a spent quota). */
  onUnavailable: (reason: MapUnavailableReason) => void
};

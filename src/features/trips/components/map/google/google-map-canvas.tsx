"use client";

import {
  APILoadingStatus, APIProvider, AdvancedMarker, Map, Polyline, useApiLoadingStatus, useMap, useMapsLibrary
} from "@vis.gl/react-google-maps";
import {
  useCallback, useEffect, useMemo, useRef, useState
} from "react";

import { useText } from "@/hooks/use-text";

import {
  CLUSTER_MAX_ZOOM, centreOf, clusterPoints, moveClearOf, stackedWith, worldPoint
} from "../map-geometry";
import { MapClusterView } from "../map-pin";
import { useMapAccess } from "../map-settings";

import type { MapCanvasMarker, MapCanvasProps, MapCanvasRoute } from "../map-canvas";
import type { AdvancedMarkerRef } from "@vis.gl/react-google-maps";
import type { RefObject } from "react";

/* The Google Maps adapter of `MapCanvasProps`: the only place the Google library is imported. */

/** The map's name in the library; a page with several maps gives each a `mapKey`. Children reach their own map through context. */
const MAP_ID = "trip-map";

/** A whole-world view until the markers are fitted. */
const DEFAULT_CENTER = { lat: 20, lng: 0 };
const DEFAULT_ZOOM = 2;
/** How close the view goes for a single marker, or markers at one spot. */
const MAX_FIT_ZOOM = 14;
const FIT_PADDING = 56;
const NEUTRAL_ROUTE = "#64748b";

/** How close the view goes to a spot a search found. */
const FOCUS_ZOOM = 15;

/**
 * Set once Google has refused the key or replaced the map with its error box.
 * It stays for the browser session: Google reports a refusal only once, and
 * the library then counts the API as loaded, so a map made afterwards would
 * show Google's error box in place of the app's notice.
 */
let refused = false;

type MarkerElement = NonNullable<AdvancedMarkerRef>;
// `Map` here is the map component, so the collection is named in full.
type MarkerElements = globalThis.Map<string, MarkerElement>;

/** Where a marker's pin is drawn on screen. */
function pinRect(marker: MarkerElement): DOMRect {
  const content = marker.content instanceof Element ? marker.content : null;

  return (content?.firstElementChild ?? content ?? marker).getBoundingClientRect();
}

/** Where every pin's centre is on screen at the current zoom. */
const pinCentres = (elements: MarkerElements) => new globalThis.Map([...elements].map(([id, element]) => [id, centreOf(pinRect(element))]));

/**
 * A CSS colour as `rgb(…)`. Map lines are painted by the map, not styled by
 * the page, so a CSS variable or an `oklch()` value has to be resolved first.
 */
function resolveColor(value: string): string {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });

  if (!context) {
    return NEUTRAL_ROUTE;
  }

  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);

  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;

  return `rgb(${red}, ${green}, ${blue})`;
}

function routeColor(color: number | null): string {
  const value = color === null ? "" : getComputedStyle(document.documentElement).getPropertyValue(`--day-${color}`).trim();

  return value ? resolveColor(value) : NEUTRAL_ROUTE;
}

/** Fits the view to the markers when the set shown changes. */
function FitToMarkers({ fitKey, markers }: Pick<MapCanvasProps, "fitKey" | "markers">) {
  const map = useMap();
  const core = useMapsLibrary("core");
  // The filter the view was last fitted for. A map opened with nothing on it is not fitted yet,
  // so the first markers to arrive (a first place, a lookup of many) are brought into view.
  const fitted = useRef<string | null>(null);
  const hasMarkers = markers.length > 0;

  useEffect(() => {
    if (!map || !core || !hasMarkers || fitted.current === fitKey) {
      return;
    }

    fitted.current = fitKey;

    const bounds = new core.LatLngBounds();
    // Airports the trip only flies through stay out of the frame, unless they are all there is.
    const framed = markers.filter((marker) => marker.fit !== false);

    (framed.length > 0 ? framed : markers).forEach((marker) => bounds.extend(marker.position));
    map.fitBounds(bounds, FIT_PADDING);

    // One spot would zoom all the way in; step back once the fit has settled.
    const listener = core.event.addListenerOnce(map, "idle", () => {
      if ((map.getZoom() ?? 0) > MAX_FIT_ZOOM) {
        map.setZoom(MAX_FIT_ZOOM);
      }
    });

    return () => listener.remove();
    // Only when the set changes, not on every render of the same markers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, core, fitKey, hasMarkers]);

  return null;
}

/**
 * Moves the view when the chosen marker would sit under the page's overlay
 * (the place card): down past it, or sideways when there is no room below.
 */
function KeepSelectedClear({ elements, overlay, selectedId }: Pick<MapCanvasProps, "overlay" | "selectedId"> & { elements: RefObject<MarkerElements> }) {
  const map = useMap();

  useEffect(() => {
    const marker = selectedId ? elements.current.get(selectedId) : undefined;
    const cover = overlay.current?.getBoundingClientRect();

    if (!map || !marker || !cover) {
      return;
    }

    const move = moveClearOf(pinRect(marker), cover, map.getDiv().getBoundingClientRect());

    // `panBy` moves the view, so the pin goes the other way.
    if (move) {
      map.panBy(-move.x, -move.y);
    }
  }, [elements, map, overlay, selectedId]);

  return null;
}

/** The box Google draws inside the map in place of an error it doesn't report to the page (a spent daily quota). */
const ERROR_BOX = ".gm-err-container";

/** Brings `focus` into view, close up, each time it names another spot. */
function ShowFocus({ focus }: Pick<MapCanvasProps, "focus">) {
  const map = useMap();
  const lat = focus?.lat;
  const lng = focus?.lng;

  useEffect(() => {
    if (!map || lat === undefined || lng === undefined) {
      return;
    }

    map.panTo({ lat, lng });

    if ((map.getZoom() ?? 0) < FOCUS_ZOOM) {
      map.setZoom(FOCUS_ZOOM);
    }
  }, [map, lat, lng]);

  return null;
}

/**
 * Tells the app when the map can't be used: Google refuses the key, the
 * script can't load, or Google replaces the map with its own error box.
 */
function LoadWatcher({ onUnavailable }: Pick<MapCanvasProps, "onUnavailable">) {
  const status = useApiLoadingStatus();
  const map = useMap();

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      refused = true;
      onUnavailable("refused");
    } else if (status === APILoadingStatus.FAILED) {
      onUnavailable("failed");
    }
  }, [onUnavailable, status]);

  useEffect(() => {
    if (!map) {
      return;
    }

    const element = map.getDiv();
    const check = () => {
      if (element.querySelector(ERROR_BOX)) {
        refused = true;
        onUnavailable("refused");
      }
    };
    const observer = new MutationObserver(check);

    check();
    observer.observe(element, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, [map, onUnavailable]);

  return null;
}

function Route({ route }: { route: MapCanvasRoute }) {
  const color = useMemo(() => routeColor(route.color), [route.color]);
  const line = route.encodedPolyline ? { encodedPath: route.encodedPolyline } : { path: route.path };

  if (route.kind === "flight") {
    // A dot every few pixels along the great circle: a flight path, not a road.
    return (
      <Polyline
        {...line}
        geodesic
        clickable={false}
        icons={[{
          icon: {
            fillColor: color, fillOpacity: 0.95, path: "M -1,0 a 1,1 0 1,0 2,0 a 1,1 0 1,0 -2,0", scale: 2, strokeOpacity: 0,
          },
          offset: "0",
          repeat: "10px",
        }]}
        strokeOpacity={0}
      />
    );
  }

  return route.dashed
    // Google has no dashed stroke: hide the line and repeat a short dash along it.
    ? (
      <Polyline
        {...line}
        clickable={false}
        icons={[{
          icon: {
            path: "M 0,-1 0,1", scale: 3, strokeColor: color, strokeOpacity: 0.9,
          },
          offset: "0",
          repeat: "14px",
        }]}
        strokeOpacity={0}
      />
    )
    : (
      <Polyline
        {...line}
        clickable={false}
        strokeColor={color}
        strokeOpacity={0.85}
        strokeWeight={4}
      />
    );
}

type Cluster = { id: string, members: MapCanvasMarker[], position: { lat: number, lng: number }, color: number | null };

/**
 * The markers as drawn at the map's zoom: the ones that stand alone, and
 * clusters of those that would cover one another. Only the zoom matters, not
 * where the map is panned to, so it is worked out again when a zoom settles.
 */
function useClusters(markers: MapCanvasMarker[], selectedId: string | null): { single: MapCanvasMarker[], clusters: Cluster[], zoomInto: (cluster: Cluster) => void } {
  const map = useMap();
  const core = useMapsLibrary("core");
  const [zoom, setZoom] = useState<number | null>(null);

  useEffect(() => {
    if (!map || !core) {
      return undefined;
    }

    const read = () => setZoom(Math.round(map.getZoom() ?? 0));

    read();

    const listener = core.event.addListener(map, "idle", read);

    return () => listener.remove();
  }, [map, core]);

  return useMemo(() => {
    const zoomInto = (cluster: Cluster) => {
      if (!map || !core) {
        return;
      }

      const bounds = new core.LatLngBounds();

      cluster.members.forEach((member) => bounds.extend(member.position));
      map.fitBounds(bounds, FIT_PADDING);
    };

    // Until the zoom is known, and close up, every marker is its own.
    if (zoom === null || zoom >= CLUSTER_MAX_ZOOM) {
      return { clusters: [], single: markers, zoomInto };
    }

    const byId = new globalThis.Map(markers.map((marker) => [marker.id, marker]));
    // The topmost pin of a group anchors it, so a cluster sits where its most important pin was.
    const ordered = [...markers].sort((a, b) => b.zIndex - a.zIndex);
    const alone = new Set(markers.filter((marker) => marker.id === selectedId || marker.draggable).map((marker) => marker.id));
    const groups = clusterPoints(ordered.map((marker) => ({ id: marker.id, ...worldPoint(marker.position, zoom) })), { alone });
    const single: MapCanvasMarker[] = [];
    const clusters: Cluster[] = [];

    for (const ids of groups) {
      const members = ids.flatMap((id) => byId.get(id) ?? []);

      if (members.length === 1) {
        single.push(members[0]);
      } else {
        const colors = new Set(members.flatMap((member) => member.colors ?? []));

        clusters.push({
          color: colors.size === 1 && members.every((member) => (member.colors ?? []).length === 1) ? [...colors][0] : null,
          id: `cluster:${members[0].id}`,
          members,
          position: {
            lat: members.reduce((sum, member) => sum + member.position.lat, 0) / members.length,
            lng: members.reduce((sum, member) => sum + member.position.lng, 0) / members.length,
          },
        });
      }
    }

    return { clusters, single, zoomInto };
  }, [core, map, markers, selectedId, zoom]);
}

/** The markers and clusters of the map; a child of the map, so it can read the zoom. */
function Markers({
  elements, markers, onMarkerClick, onMarkerDragEnd, selectedId,
}: Pick<MapCanvasProps, "markers" | "onMarkerClick" | "onMarkerDragEnd" | "selectedId"> & { elements: RefObject<MarkerElements> }) {
  const t = useText("trips.trip.guides.map");
  const { clusters, single, zoomInto } = useClusters(markers, selectedId);

  return (
    <>
      {clusters.map((cluster) => (
        <AdvancedMarker
          key={cluster.id}
          anchorLeft="-50%"
          anchorTop="-50%"
          draggable={false}
          position={cluster.position}
          title={t("cluster", { count: cluster.members.length })}
          zIndex={Math.max(...cluster.members.map((member) => member.zIndex))}
          onClick={() => zoomInto(cluster)}
        >
          <MapClusterView color={cluster.color} count={cluster.members.length} />
        </AdvancedMarker>
      ))}
      {single.map((marker) => (
        <AdvancedMarker
          key={marker.id}
          ref={(element) => {
            if (element) {
              elements.current.set(marker.id, element);
            } else {
              elements.current.delete(marker.id);
            }
          }}
          anchorLeft="-50%"
          anchorTop="-50%"
          // Said outright: given a drag handler and no `draggable`, the library makes every marker draggable.
          draggable={marker.draggable === true}
          position={marker.position}
          title={marker.label}
          zIndex={marker.zIndex}
          onClick={() => onMarkerClick(marker.id, stackedWith(marker.id, pinCentres(elements.current)))}
          onDragEnd={(event) => {
            const position = event.latLng?.toJSON();

            if (position) {
              onMarkerDragEnd?.(marker.id, position);
            }
          }}
        >
          {marker.content}
        </AdvancedMarker>
      ))}
    </>
  );
}

export function GoogleMapCanvas({
  fitKey, focus, mapKey, markers, onBackgroundClick, onMarkerClick, onMarkerDragEnd, onUnavailable, overlay, routes, selectedId, theme,
}: MapCanvasProps) {
  const access = useMapAccess();
  const elements = useRef<MarkerElements>(new globalThis.Map());
  const onLoadError = useCallback(() => onUnavailable("failed"), [onUnavailable]);

  // A key refused earlier in this session is refused still (see `refused`): say so without making a map.
  useEffect(() => {
    if (refused) {
      onUnavailable("refused");
    }
  }, [onUnavailable]);

  if (!access || refused) {
    return null;
  }

  const { apiKey, mapId } = access.google;

  return (
    <APIProvider apiKey={apiKey} onError={onLoadError}>
      <Map
        // The colour scheme is fixed when a map is created, so each theme has its own.
        key={theme}
        disableDefaultUI
        reuseMaps
        zoomControl
        className="size-full"
        clickableIcons={false}
        colorScheme={theme === "dark" ? "DARK" : "LIGHT"}
        defaultCenter={DEFAULT_CENTER}
        defaultZoom={DEFAULT_ZOOM}
        gestureHandling="greedy"
        id={mapKey ? `${MAP_ID}-${mapKey}` : MAP_ID}
        mapId={mapId}
        onClick={(event) => {
          if (event.detail.latLng) {
            onBackgroundClick(event.detail.latLng);
          }
        }}
      >
        <LoadWatcher onUnavailable={onUnavailable} />
        <FitToMarkers fitKey={fitKey} markers={markers} />
        <ShowFocus focus={focus} />
        <KeepSelectedClear elements={elements} overlay={overlay} selectedId={selectedId} />
        {routes.map((route) => <Route key={route.id} route={route} />)}
        <Markers elements={elements} markers={markers} selectedId={selectedId} onMarkerClick={onMarkerClick} onMarkerDragEnd={onMarkerDragEnd} />
      </Map>
    </APIProvider>
  );
}

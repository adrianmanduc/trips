"use client";

import {
  APILoadingStatus, APIProvider, AdvancedMarker, Map, Polyline, useApiLoadingStatus, useMap, useMapsLibrary
} from "@vis.gl/react-google-maps";
import { useEffect, useMemo } from "react";

import { useMapSettings } from "../map-settings";

import type { MapCanvasProps, MapCanvasRoute } from "../map-canvas";

/* The Google Maps adapter of `MapCanvasProps`: the only place the Google library is imported. */

const MAP_ID = "trip-map";

/** A whole-world view until the markers are fitted. */
const DEFAULT_CENTER = { lat: 20, lng: 0 };
const DEFAULT_ZOOM = 2;
/** How close the view goes for a single marker, or markers at one spot. */
const MAX_FIT_ZOOM = 14;
const FIT_PADDING = 56;
const NEUTRAL_ROUTE = "#64748b";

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
  const map = useMap(MAP_ID);
  const core = useMapsLibrary("core");

  useEffect(() => {
    if (!map || !core || markers.length === 0) {
      return;
    }

    const bounds = new core.LatLngBounds();

    markers.forEach((marker) => bounds.extend(marker.position));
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
  }, [map, core, fitKey]);

  return null;
}

/** The box Google draws inside the map in place of an error it doesn't report to the page (a spent daily quota). */
const ERROR_BOX = ".gm-err-container";

/**
 * Tells the app when the map can't be used: Google refuses the key, the
 * script can't load, or Google replaces the map with its own error box.
 */
function LoadWatcher({ onUnavailable }: Pick<MapCanvasProps, "onUnavailable">) {
  const status = useApiLoadingStatus();
  const map = useMap(MAP_ID);

  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
      onUnavailable();
    }
  }, [onUnavailable, status]);

  useEffect(() => {
    if (!map) {
      return;
    }

    const element = map.getDiv();
    const check = () => {
      if (element.querySelector(ERROR_BOX)) {
        onUnavailable();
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

export function GoogleMapCanvas({
  fitKey, markers, onBackgroundClick, onMarkerClick, onUnavailable, routes, theme,
}: MapCanvasProps) {
  const settings = useMapSettings();

  if (!settings) {
    return null;
  }

  const { apiKey, mapId } = settings.google;

  return (
    <APIProvider apiKey={apiKey} onError={onUnavailable}>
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
        id={MAP_ID}
        mapId={mapId}
        onClick={onBackgroundClick}
      >
        <LoadWatcher onUnavailable={onUnavailable} />
        <FitToMarkers fitKey={fitKey} markers={markers} />
        {routes.map((route) => <Route key={route.id} route={route} />)}
        {markers.map((marker) => (
          <AdvancedMarker
            key={marker.id}
            anchorLeft="-50%"
            anchorTop="-50%"
            position={marker.position}
            title={marker.label}
            zIndex={marker.zIndex}
            onClick={() => onMarkerClick(marker.id)}
          >
            {marker.content}
          </AdvancedMarker>
        ))}
      </Map>
    </APIProvider>
  );
}

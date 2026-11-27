"use client";

import { useMemo } from "react";

import { useText } from "@/hooks/use-text";

import { describePin } from "../../domain/map-pins";

import { MapPinView } from "./map-pin";

import type { MapCanvasMarker } from "./map-canvas";
import type { MapMarker } from "../../domain/map-features";

/** Above every other pin, so the chosen one is never hidden. */
export const SELECTED_Z = 1000;

/**
 * The trip's markers as the canvas draws them: each with its pin (day
 * colour, visiting number, hotel or small dot), its accessible name and its
 * place in the stack. Shared by every map of the trip, so a place looks the
 * same on the Map page and on a day's own map.
 */
export function useMapPins(markers: MapMarker[], selectedId: string | null): MapCanvasMarker[] {
  const t = useText("trips.trip.guides.map");

  return useMemo(() => markers.map((marker, index) => {
    const pin = describePin(marker);
    const isSelected = marker.id === selectedId;
    const label = pin.variant === "stay"
      ? t("marker.hotel", { name: marker.place.name })
      : pin.label === null ? marker.place.name : t("marker.numbered", { name: marker.place.name, number: pin.label });

    return {
      colors: pin.colors,
      content: <MapPinView kind={marker.place.kind} pin={pin} selected={isSelected} />,
      fit: marker.frame,
      id: marker.id,
      label,
      position: marker.position,
      // Earlier stops over later ones, numbered pins over the small unnumbered ones.
      zIndex: isSelected ? SELECTED_Z : (pin.label === null ? 0 : markers.length) + markers.length - index,
    };
  }), [markers, selectedId, t]);
}

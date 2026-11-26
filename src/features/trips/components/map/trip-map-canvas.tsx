"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";
import { appConfig } from "@/config";

import type { MapCanvasProps } from "./map-canvas";
import type { MapProvider } from "@/config";
import type { ComponentType } from "react";

function CanvasLoading() {
  return <Skeleton className="size-full rounded-none" />;
}

/**
 * One adapter per provider, each loaded only when a map is shown (so pages
 * without a map carry no map library). See `map-canvas.ts` to add one.
 */
const CANVASES: Record<MapProvider, ComponentType<MapCanvasProps>> = {
  google: dynamic(
    () => import("./google/google-map-canvas").then((module) => ({ default: module.GoogleMapCanvas })),
    { loading: CanvasLoading, ssr: false },
  ),
};

/** Whether the configured provider has what it needs to draw a map. */
export function isMapConfigured(): boolean {
  const { google, provider } = appConfig.maps;

  return provider === "google" && Boolean(google.apiKey && google.mapId);
}

/** The map itself, drawn by the configured provider. */
export function TripMapCanvas(props: MapCanvasProps) {
  const Canvas = CANVASES[appConfig.maps.provider];

  return <Canvas {...props} />;
}

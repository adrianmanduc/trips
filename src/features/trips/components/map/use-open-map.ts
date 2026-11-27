"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { HTTP_STATUS_CODES, isHttpClientError } from "@/lib/http";

import { mapQueries } from "../../api/queries";

import { useMapSettings } from "./map-settings";

import type { MapAccess } from "../../types";

/**
 * Where a page is with showing its map:
 * - `unconfigured`: maps are not set up.
 * - `waiting`: the map is shown on demand and nobody asked yet.
 * - `opening`: the server is being asked for what the map needs.
 * - `open`: it answered; draw the map with `access`.
 * - `limit`: the application's cap on map loads is reached; no map for now.
 * - `failed`: the server could not be asked; asking again may work.
 */
export type MapOpening =
  | { status: "unconfigured" | "waiting" | "opening" | "limit" | "failed" }
  | { status: "open", access: MapAccess };

/**
 * Asks the server for what the map needs (the map key) when a map is about
 * to be shown: at once where the page shows its map straight away, otherwise
 * when `open` is called ("Show map"). Each answer is one counted map load,
 * so it is asked once and kept for as long as the page is open: moving
 * between a trip's pages does not ask again, a reload does.
 */
export function useOpenMap({ onDemand }: { onDemand?: boolean } = {}): { opening: MapOpening, open: () => void } {
  const settings = useMapSettings();
  const [asked, setAsked] = useState(false);
  // A map that is a side panel always waits to be asked for, whatever the page's own rule is.
  const wanted = settings !== null && (asked || !(onDemand ?? settings.onDemand));
  const {
    data, error, isError, isFetching, refetch,
  } = useQuery({ ...mapQueries.access(settings?.accessPath ?? ""), enabled: wanted });

  const open = useCallback(() => {
    setAsked(true);

    // A refusal is not asked again by itself: only when the person asks.
    if (isError) {
      void refetch();
    }
  }, [isError, refetch]);

  const opening: MapOpening = settings === null
    ? { status: "unconfigured" }
    : data
      ? { access: data, status: "open" }
      : isFetching
        ? { status: "opening" }
        : isError
          ? { status: isHttpClientError(error) && error.response?.status === HTTP_STATUS_CODES.TOO_MANY_REQUESTS ? "limit" : "failed" }
          : { status: wanted ? "opening" : "waiting" };

  return { open, opening };
}

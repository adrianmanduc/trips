import { queryOptions } from "@tanstack/react-query";

import {
  getTrip, listSnapshots, listTrips, openMap, previewRestore
} from "./service";

export const tripQueries = {
  all: () => ["trips"] as const,
  list: () =>
    queryOptions({
      queryFn: listTrips,
      queryKey: [...tripQueries.all(), "list"] as const,
      // Another member may edit at the same time; refresh when the tab regains focus.
      refetchOnWindowFocus: true,
      staleTime: 30_000,
    }),
  /** One trip as the current viewer sees it. Day view, guides and Trip To-dos all read this. */
  detail: (tripId: string) =>
    queryOptions({
      queryFn: () => getTrip(tripId),
      queryKey: [...tripQueries.all(), "detail", tripId] as const,
      // Another member's edits show when the tab comes back, but not on every switch back from Maps or
      // WhatsApp on a phone: the whole trip is downloaded again only when it is two minutes old.
      refetchOnWindowFocus: true,
      staleTime: 120_000,
    }),
  /**
   * The trip's saved versions, for Settings. Keyed under the trip, so every
   * change that refreshes the trip (an import or date change saves one
   * automatically) refreshes the list too.
   */
  snapshots: (tripId: string) =>
    queryOptions({
      queryFn: () => listSnapshots(tripId),
      queryKey: [...tripQueries.detail(tripId).queryKey, "snapshots"] as const,
      staleTime: 30_000,
    }),
  /** What restoring a snapshot would bring back; always fresh, since it names the revision to restore at. */
  restorePreview: (tripId: string, snapshotId: string) =>
    queryOptions({
      gcTime: 0,
      queryFn: () => previewRestore(tripId, snapshotId),
      queryKey: [...tripQueries.snapshots(tripId).queryKey, snapshotId, "preview"] as const,
      retry: false,
      staleTime: 0,
    }),
};

export const mapQueries = {
  /**
   * What the map needs to be drawn. Every fetch is one counted map load, so
   * it is fetched once and kept while the page is open: never refetched,
   * never retried, and a refusal (the cap is reached) is not asked again
   * until the person does.
   */
  access: (accessPath: string) =>
    queryOptions({
      gcTime: Infinity,
      queryFn: () => openMap(accessPath),
      queryKey: ["maps", "access", accessPath] as const,
      refetchOnMount: false,
      refetchOnReconnect: false,
      refetchOnWindowFocus: false,
      retry: false,
      retryOnMount: false,
      staleTime: Infinity,
    }),
};

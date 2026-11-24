"use client";

import { notifyManager, useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";

import type { QueryKey } from "@tanstack/react-query";

/**
 * Reads a query's cached data and follows its updates, without creating the
 * query or fetching. For parts of a page that only show what another part
 * loads (e.g. a navigation bar beside the trip it describes).
 *
 * Unlike `useQuery({ enabled: false })`, reading never adds an empty query to
 * the cache. That matters on the server: an empty query created before a
 * `HydrationBoundary` makes React Query defer hydrating the prefetched data
 * to an effect, which never runs there, so the page would render its loading
 * state instead of the data.
 *
 * The server render and hydration show no data (such readers render before
 * the data streams in), so hydration always matches; the cached data shows
 * right after.
 */
export function useCachedQueryData<TData>(queryKey: QueryKey): TData | undefined {
  const queryClient = useQueryClient();
  // Batched like React Query's own hooks: the cache also notifies while other
  // components render (hydrating, adding observers), so updates wait until then.
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
    [queryClient],
  );

  return useSyncExternalStore(subscribe, () => queryClient.getQueryData<TData>(queryKey), noData);
}

function noData() {
  return undefined;
}

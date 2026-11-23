import { queryOptions } from "@tanstack/react-query";

import { getTrip, listTrips } from "./service";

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
      refetchOnWindowFocus: true,
      staleTime: 30_000,
    }),
};

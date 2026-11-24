import { queryOptions } from "@tanstack/react-query";

import { listShareLinks } from "./service";

export const shareQueries = {
  all: () => ["share-links"] as const,
  /** A trip's share links, for its planners in Settings. */
  list: (tripId: string) =>
    queryOptions({
      queryFn: () => listShareLinks(tripId),
      queryKey: [...shareQueries.all(), tripId] as const,
      // "Last opened" changes when someone unlocks a link.
      refetchOnWindowFocus: true,
      staleTime: 30_000,
    }),
};

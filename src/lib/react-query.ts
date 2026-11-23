import { QueryClient } from "@tanstack/react-query";

import { appConfig } from "@/config";

import type { QueryClientConfig } from "@tanstack/react-query";

/**
 * A QueryClient with the app's defaults. The browser keeps one for the
 * session; server rendering makes a fresh one per render so requests never
 * share cached data. Pages that prefetch on the server use their own client
 * per request (`PrefetchBoundary` in `react-query-server.tsx`).
 */
export function createQueryClient(config: QueryClientConfig = {}) {
  return new QueryClient({
    ...config,
    defaultOptions: {
      ...config.defaultOptions,
      queries: {
        retry: appConfig.queries.retries,
        staleTime: appConfig.queries.staleTime,
        ...config.defaultOptions?.queries,
      },
    },
  });
}

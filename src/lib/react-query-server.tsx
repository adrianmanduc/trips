import "server-only";

import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { Logger } from "@/lib/logger";

import { createQueryClient } from "./react-query";

import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

type PrefetchBoundaryProps = {
  /**
   * Fills the cache on the server. Use the same query keys the client
   * components read, with server-side fetchers (use-cases, not `/api` calls).
   */
  prefetch: (queryClient: QueryClient) => Promise<unknown>,
  /**
   * Sees a failed prefetch first. It may throw (e.g. Next's `notFound()`) to
   * turn the failure into a page outcome; otherwise the browser loads the data.
   */
  onError?: (error: unknown) => void,
  children: ReactNode
};

/**
 * Loads a page's data while it renders on the server and hands it to React
 * Query in the browser, so client components find it already cached. A
 * failed prefetch is not an error here: the component fetches it again in
 * the browser and shows its own error state.
 */
export async function PrefetchBoundary({ children, onError, prefetch }: PrefetchBoundaryProps) {
  // A fresh client per request: requests never share cached data.
  const queryClient = createQueryClient();

  try {
    await prefetch(queryClient);
  } catch (error) {
    onError?.(error);
    // Rendering goes on without the data; the browser loads it and shows its own states.
    Logger.warn("Server prefetch failed; the browser will load the data", { data: { error: error instanceof Error ? error.name : "unknown" } });
  }

  return <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>;
}

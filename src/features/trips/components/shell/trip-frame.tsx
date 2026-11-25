"use client";

import { createContext, use } from "react";

import { useCachedQueryData } from "@/hooks/use-cached-query-data";
import { routes } from "@/utils/routes";

import { tripQueries } from "../../api/queries";

import type { TripReadModel } from "../../types";
import type { ReactNode } from "react";

/**
 * How the trip's pages are served, set once by the route tree's layout:
 * `base` is where its pages live (a member's `/trips/<id>`, a share-link
 * viewer's `/share/<linkId>`), and `model` is a trip the server already
 * loaded for a share-link viewer. With a `model`, the shell never fetches the
 * trip in the browser and nothing goes into the query cache.
 */
export type TripFrame = {
  base: string,
  model?: TripReadModel,
  /** A share-link viewer's link, for its Lock action. */
  linkId?: string
};

const TripFrameContext = createContext<TripFrame | null>(null);

export function TripFrameProvider({ children, value }: { value: TripFrame, children: ReactNode }) {
  return <TripFrameContext value={value}>{children}</TripFrameContext>;
}

/** The frame, or null on member pages (which don't set one). */
export function useTripFrame(): TripFrame | null {
  return use(TripFrameContext);
}

/** Where this trip's pages live: the frame's base, else the member's `/trips/<id>`. */
export function useTripBase(tripId: string): string {
  return use(TripFrameContext)?.base ?? routes.tripBase(tripId);
}

/**
 * The trip as the shell has it, for parts rendered beside the shell (header
 * strip, phone bar): a share-link viewer's server-loaded trip, else whatever
 * the shell's query cached. Never fetches, nor creates the query.
 */
export function useShellModel(tripId: string): TripReadModel | undefined {
  const frame = use(TripFrameContext);
  const cached = useCachedQueryData<TripReadModel>(tripQueries.detail(tripId).queryKey);

  return frame?.model ?? cached;
}

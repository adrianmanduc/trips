"use client";

import { createContext, use } from "react";

import { useCachedQueryData } from "@/hooks/use-cached-query-data";
import { routes } from "@/utils/routes";

import { tripQueries } from "../../api/queries";

import type { TripReadModel } from "../../types";
import type { ReactNode } from "react";

/**
 * A trip served to someone outside the workspace (a share-link viewer), set
 * once by that route tree's layout. Member pages have no frame. `base` is
 * where the pages live (`/share/<linkId>`); `model` is the trip the server
 * already loaded through the viewer's projection, so the shell never fetches
 * it in the browser and nothing goes into the query cache; `menuItems` are
 * the viewer's own actions for the phone's More sheet (e.g. Lock), so the
 * trip's navigation needn't know where they come from.
 */
export type TripFrame = {
  base: string,
  model: TripReadModel,
  menuItems: ReactNode
};

const TripFrameContext = createContext<TripFrame | null>(null);

export function TripFrameProvider({ children, value }: { value: TripFrame, children: ReactNode }) {
  return <TripFrameContext value={value}>{children}</TripFrameContext>;
}

/** The frame, or null on member pages. */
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

"use client";

import { createContext, use } from "react";

import type { TripLayout } from "./use-trip-page";
import type { TripDay } from "../../domain/trip-days";
import type { TripReadModel } from "../../types";

export type TripContextValue = {
  tripId: string,
  layout: TripLayout,
  model: TripReadModel,
  days: TripDay[]
};

const TripContext = createContext<TripContextValue | null>(null);

export const TripProvider = TripContext;

/**
 * Whether this viewer may tick tasks (`todo.setStatus`). Workspace members
 * hold every permission; no share-link level has it in v1. A level that adds
 * it later needs the read model to carry the viewer's permissions.
 */
export function canTickTodos(model: TripReadModel): boolean {
  return model.audience === "member";
}

/** The open trip, for pages inside `TripShell` (which renders them only once the trip has loaded). */
export function useTripContext(): TripContextValue {
  const value = use(TripContext);

  if (!value) {
    throw new Error("useTripContext needs TripShell");
  }

  return value;
}

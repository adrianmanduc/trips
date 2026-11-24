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

/**
 * Whether this viewer may edit the trip (`trip.edit`). Workspace members
 * hold every permission; share-link viewers never edit. The server re-checks
 * every write; this only decides which controls render.
 */
export function canEdit(model: TripReadModel): boolean {
  return model.audience === "member";
}

/** Edit controls show only in the Plan layout, and only to viewers who may edit. */
export function useCanEdit(): boolean {
  const { layout, model } = useTripContext();

  return layout === "plan" && canEdit(model);
}

/** The open trip, or null outside `TripShell` (for parts also shown on their own, e.g. a timeline). */
export function useOptionalTripContext(): TripContextValue | null {
  return use(TripContext);
}

export type MemberTripModel = Extract<TripReadModel, { audience: "member" }>;

/**
 * The open trip as a workspace member sees it (full document, revision and
 * record versions), for edit sheets and dialogs. They render only when
 * `useCanEdit()` is true, so any other viewer reaching one is a bug.
 */
export function useMemberTrip(): TripContextValue & { model: MemberTripModel } {
  const context = useTripContext();
  const { model } = context;

  if (model.audience !== "member") {
    throw new Error("useMemberTrip needs a workspace member's trip");
  }

  return { ...context, model };
}

/** The open trip, for pages inside `TripShell` (which renders them only once the trip has loaded). */
export function useTripContext(): TripContextValue {
  const value = use(TripContext);

  if (!value) {
    throw new Error("useTripContext needs TripShell");
  }

  return value;
}

"use client";

import { createContext, use, useMemo } from "react";

import { useClientNow } from "@/hooks/use-client-now";
import { useIsOnline } from "@/hooks/use-is-online";

import { resolveTripDay, tripDayInput } from "../../domain/current-day";
import { describeTripDays } from "../../domain/trip-days";

import type { TripLayout } from "./use-trip-page";
import type { TripDayState } from "../../domain/current-day";
import type { TripDay } from "../../domain/trip-days";
import type { TripReadModel } from "../../types";
import type { ReactNode } from "react";

export type TripContextValue = {
  tripId: string,
  layout: TripLayout,
  model: TripReadModel,
  days: TripDay[]
};

const TripContext = createContext<TripContextValue | null>(null);

/** How often the browser works "today" out again: each minute, so it moves on at midnight. */
const TODAY_INTERVAL_MS = 60_000;

/**
 * Where today falls in the trip, worked out in the browser so it moves on at
 * midnight while the page stays open and a page saved earlier still finds
 * today. Until the page has mounted it is the server's `model.today`, so the
 * first render matches the server's HTML.
 */
export function useTripToday(model: TripReadModel): TripDayState {
  const now = useClientNow(TODAY_INTERVAL_MS);
  const step = now?.getTime() ?? null;
  const { today, trip } = model;

  return useMemo(
    () => (step === null ? today : resolveTripDay(tripDayInput(trip), new Date(step))),
    [step, today, trip],
  );
}

/**
 * Hands the open trip to its pages. "Today" (`model.today` and each day's
 * `isToday`) is the browser's, from `useTripToday`.
 */
export function TripProvider({
  children, layout, model: loaded, tripId,
}: { tripId: string, layout: TripLayout, model: TripReadModel, children: ReactNode }) {
  const today = useTripToday(loaded);
  const value = useMemo(() => {
    const model = today === loaded.today ? loaded : { ...loaded, today };

    return {
      days: describeTripDays(model.trip, today), layout, model, tripId,
    };
  }, [layout, loaded, today, tripId]);

  return <TripContext value={value}>{children}</TripContext>;
}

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

/**
 * Edit controls show only in the Plan layout, only to viewers who may edit,
 * and only with a connection: offline, a saved page is for reading (the
 * offline banner says why), so no change can fail half-way.
 */
export function useCanEdit(): boolean {
  const { layout, model } = useTripContext();
  const isOnline = useIsOnline();

  return layout === "plan" && canEdit(model) && isOnline;
}

/** Whether ticking to-dos is possible now: for viewers who may tick, and with a connection. */
export function useCanTickTodos(): boolean {
  const { model } = useTripContext();
  const isOnline = useIsOnline();

  return canTickTodos(model) && isOnline;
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

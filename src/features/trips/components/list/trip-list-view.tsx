"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRightIcon, CloudAlertIcon, RotateCwIcon } from "lucide-react";

import { OfflineMarker } from "@/components/common/offline-marker";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/hooks/use-is-online";
import { useText } from "@/hooks/use-text";

import { tripQueries } from "../../api/queries";
import { groupTrips } from "../../domain/trip-list";

import { TripCard } from "./trip-card";
import { TripListActions } from "./trip-dialogs";
import { TripListSkeleton } from "./trip-list-skeleton";
import { EmptyState, LoadErrorState, OfflineState } from "./trip-list-states";

import type { TripPhase } from "../../domain/trip-list";

const OPEN_GROUPS = ["now", "upcoming", "later"] as const satisfies readonly TripPhase[];

/** The page heading above a full-panel state, so the page keeps its shape. */
function ListFrame({ children }: { children: React.ReactNode }) {
  const t = useText("trips.list");

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
      {children}
    </div>
  );
}

/**
 * The workspace's trips, grouped by when they happen: in progress first, then
 * upcoming, later and (collapsed) past, as full-width cards. Reads only from
 * React Query, so it works the same whether the page prefetched the list on
 * the server or leaves it to the browser (`appConfig.dataLoading`). The page
 * wraps it in a `TripDialogsProvider`, which owns the dialogs.
 */
export function TripListView({ offlineTag }: { offlineTag?: string }) {
  const t = useText("trips.list");
  const {
    data: trips, fetchStatus, isError, isFetching, isPending, isRefetchError, refetch
  } = useQuery(tripQueries.list());
  const isOnline = useIsOnline();

  // Without a connection a paused request would keep the skeleton up and a
  // failed one would blame the server; React Query refetches once back online.
  if (!trips && (fetchStatus === "paused" || !isOnline)) {
    return <ListFrame><OfflineState /></ListFrame>;
  }

  if (isPending) {
    return <TripListSkeleton />;
  }

  if (isError && !trips) {
    return <ListFrame><LoadErrorState isRetrying={isFetching} onRetry={() => void refetch()} /></ListFrame>;
  }

  const groups = groupTrips(trips);
  const isEmpty = trips.length === 0;

  return (
    <div>
      {/* The list loaded: the offline worker may keep this page for this account. */}
      {offlineTag && <OfflineMarker value={offlineTag} />}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
        {!isEmpty && <TripListActions className="hidden gap-2 sm:flex" />}
      </div>

      {isRefetchError && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border/80 bg-card px-4 py-3" role="status">
          <p className="flex min-w-0 items-center gap-2.5 text-sm text-muted-foreground">
            <CloudAlertIcon aria-hidden="true" className="size-4 shrink-0" />
            {t("refreshFailed")}
          </p>
          <Button
            loading={isFetching}
            size="sm"
            startContent={<RotateCwIcon aria-hidden="true" />}
            variant="ghost"
            onClick={() => void refetch()}
          >
            {t("retry")}
          </Button>
        </div>
      )}

      {isEmpty ? <EmptyState /> : (
        <div className="mt-6 flex flex-col gap-8">
          {OPEN_GROUPS.filter((phase) => groups[phase].length > 0).map((phase) => (
            <section key={phase} aria-labelledby={`trips-${phase}`}>
              <h2 className="mb-3 text-base font-semibold text-muted-foreground" id={`trips-${phase}`}>
                {t(`groups.${phase}`)}
              </h2>
              <ul className="flex flex-col gap-3">
                {groups[phase].map((trip) => (
                  <li key={trip.id}><TripCard trip={trip} /></li>
                ))}
              </ul>
            </section>
          ))}

          {groups.past.length > 0 && (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
                <ChevronRightIcon aria-hidden="true" className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
                {t("groups.past")}
                <span className="font-normal">{t("pastCount", { count: groups.past.length })}</span>
              </summary>
              <ul className="mt-3 flex flex-col gap-3">
                {groups.past.map((trip) => (
                  <li key={trip.id}><TripCard trip={trip} /></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

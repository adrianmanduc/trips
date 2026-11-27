"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeftIcon } from "lucide-react";

import { OfflineMarker } from "@/components/common/offline-marker";
import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";
import { getHttpErrorCategory } from "@/lib/http";
import { routes } from "@/utils/routes";

import { tripQueries } from "../../api/queries";
import { AddUndatedDayButton } from "../edit/day-actions";
import { TripOfflineSupport } from "../offline/trip-offline";

import { TripProvider, canEdit, useTripContext } from "./trip-context";
import { useTripFrame } from "./trip-frame";
import { MEMBER_SETTINGS_GUIDES } from "./trip-guides";
import {
  TripDaysNav, TripGuidesNav, TripSettingsLink
} from "./trip-nav";
import { TripLoadFailed, TripNotFound, TripShellSkeleton } from "./trip-shell-states";
import { useTripPage } from "./use-trip-page";

import type { TripLayout } from "./use-trip-page";
import type { TripReadModel } from "../../types";
import type { ReactNode } from "react";

type TripShellProps = {
  tripId: string,
  layout: TripLayout,
  children: ReactNode,
  /**
   * A member's account tag for the offline service worker, written into the
   * page once the trip has loaded so the worker may keep it for that account.
   * Absent for share-link viewers and previews: nothing of theirs is kept.
   */
  offlineTag?: string
};

/**
 * Frame of every trip page in both layouts. A member's trip loads from React
 * Query (prefetched on the server or fetched here, per
 * `appConfig.dataLoading.trip`), with loading, missing and failed states
 * handled once. A share-link viewer's trip comes from the server through the
 * `TripFrame`, so nothing is fetched or cached in the browser. Lays out a
 * sticky sidebar (guides, then days) beside the content on desktop. Pages
 * read the trip with `useTripContext`.
 */
export function TripShell(props: TripShellProps) {
  const frameModel = useTripFrame()?.model;

  return frameModel ? <TripShellFrame {...props} model={frameModel} /> : <QueriedTripShell {...props} />;
}

function QueriedTripShell({
  children, layout, offlineTag, tripId,
}: TripShellProps) {
  const {
    data: model, error, isError, isFetching, isPending, refetch
  } = useQuery(tripQueries.detail(tripId));

  if (isPending) {
    return <TripShellSkeleton />;
  }

  if (isError && !model) {
    return getHttpErrorCategory(error) === "notFound"
      ? <TripNotFound />
      : <TripLoadFailed isRetrying={isFetching} onRetry={() => void refetch()} />;
  }

  return <TripShellFrame layout={layout} model={model} offlineTag={offlineTag} tripId={tripId}>{children}</TripShellFrame>;
}

function TripShellFrame({
  children, layout, model, offlineTag, tripId,
}: TripShellProps & { model: TripReadModel }) {
  return (
    <TripProvider layout={layout} model={model} tripId={tripId}>
      <TripShellLayout offlineTag={offlineTag}>{children}</TripShellLayout>
    </TripProvider>
  );
}

/** The sidebar and content column, reading the trip (and the browser's today) from `TripProvider`. */
function TripShellLayout({ children, offlineTag }: { children: ReactNode, offlineTag?: string }) {
  const t = useText("trips.trip.nav");
  const {
    days, layout, model, tripId,
  } = useTripContext();
  const { href, page } = useTripPage(tripId, layout);
  const onSummary = page === "";
  // Share-link viewers have no list of trips to go back to.
  const isMember = model.audience === "member";

  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <nav
        aria-label={t("label")}
        className="sticky top-24 hidden max-h-[calc(100svh-7rem)] scrollbar-subtle flex-col gap-6 self-start overflow-y-auto overscroll-contain pb-6 lg:flex"
      >
        <div className="flex flex-col gap-0.5">
          {/* Members find Resources (and Save for offline) in Settings. */}
          <TripGuidesNav exclude={isMember ? MEMBER_SETTINGS_GUIDES : undefined} layout={layout} trip={model.trip} tripId={tripId} />
          {isMember && <TripSettingsLink layout={layout} tripId={tripId} />}
        </div>
        <section aria-labelledby="trip-nav-days">
          <h2 className="mb-1.5 px-2.5 text-sm font-semibold text-muted-foreground" id="trip-nav-days">{t("days")}</h2>
          <TripDaysNav days={days} layout={layout} tripId={tripId} />
          {layout === "plan" && canEdit(model) && <div className="mt-0.5"><AddUndatedDayButton /></div>}
        </section>
      </nav>
      {/* The content column; a map panel can sit beside it later (Milestone 3). */}
      <div className="min-w-0">
        {(!onSummary || isMember) && (
          <Link
            className={`
                touch-target relative -ms-1 mb-5 inline-flex max-w-full items-center gap-1 rounded-md px-1 py-0.5 text-sm text-muted-foreground
                transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring
                motion-reduce:transition-none
              `}
            href={onSummary ? routes.home : href("")}
          >
            <ChevronLeftIcon aria-hidden="true" className="size-4 shrink-0" />
            {/* One level up: the summary goes back to the trips; any other page back to the trip's summary. */}
            <span className="truncate">{onSummary ? t("allTrips") : model.trip.title}</span>
          </Link>
        )}
        {isMember && offlineTag && <OfflineMarker value={offlineTag} />}
        {isMember && <TripOfflineSupport />}
        {children}
      </div>
    </div>
  );
}

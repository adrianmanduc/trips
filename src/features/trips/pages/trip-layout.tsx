import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { appConfig } from "@/config";
import { AccountMenu } from "@/features/auth/components/account-menu";
import { NoAccessPage } from "@/features/auth/pages/no-access";
import { getMemberAccess } from "@/features/auth/server/context";
import { offlineAccountTag } from "@/lib/offline-account";
import { PrefetchBoundary } from "@/lib/react-query-server";
import { createClient } from "@/lib/supabase/server";
import { routes } from "@/utils/routes";

import { tripQueries } from "../api/queries";
import { MapSettingsProvider } from "../components/map/map-settings";
import { TripShell } from "../components/shell/trip-shell";
import { TripShellSkeleton } from "../components/shell/trip-shell-states";
import { createTripsContext } from "../server/context";
import { isTripNotFound } from "../server/errors";
import { getMapSettings } from "../server/map-settings";

import { TripChrome } from "./trip-chrome";

import type { TripLayout as Layout } from "../components/shell/use-trip-page";
import type { ReactNode } from "react";

const tripIdSchema = z.uuid();

type TripLayoutProps = {
  tripId: string,
  layout: Layout,
  children: ReactNode
};

/**
 * Every page of a trip for workspace members, in the Plan or the Travel
 * layout (share-link viewers have their own layout under `/share`). The trip
 * loads once here:
 * prefetched on the server behind a skeleton, or in the browser, per
 * `appConfig.dataLoading.trip`; a trip that does not exist for this member
 * is a 404.
 */
export async function TripLayout({ children, layout, tripId }: TripLayoutProps) {
  const access = await getMemberAccess(await createClient());

  if (access.status === "signed-out") {
    redirect(`${routes.signIn}?redirectTo=${encodeURIComponent(routes.tripPage(tripId, layout))}`);
  }

  if (access.status === "forbidden") {
    return <NoAccessPage email={access.email} />;
  }

  if (!tripIdSchema.safeParse(tripId).success) {
    notFound();
  }

  // No map key here: the page asks for it when a map is about to be shown (in Plan, when the planner asks for the map).
  const shell = (
    <MapSettingsProvider value={getMapSettings({ accessPath: routes.tripMapAccess(tripId), onDemand: layout === "plan" })}>
      <TripShell layout={layout} offlineTag={offlineAccountTag(access.userId)} tripId={tripId}>{children}</TripShell>
    </MapSettingsProvider>
  );

  return (
    <TripChrome accountActions={<AccountMenu email={access.email} />} layout={layout} tripId={tripId}>
      {appConfig.dataLoading.trip === "server"
        ? (
          <Suspense fallback={<TripShellSkeleton />}>
            <PrefetchBoundary
              prefetch={async (queryClient) => {
                const { service, viewer } = await createTripsContext();

                // Same key as the browser's query; the viewer is the signed-in member.

                await queryClient.fetchQuery({
                  queryFn: () => service.getTrip(viewer, tripId), queryKey: tripQueries.detail(tripId).queryKey, retry: false,
                });
              }}
              onError={(error) => {
                if (isTripNotFound(error)) {
                  notFound();
                }
              }}
            >
              {shell}
            </PrefetchBoundary>
          </Suspense>
        )
        : shell}
    </TripChrome>
  );
}

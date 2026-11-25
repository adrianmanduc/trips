import { Suspense } from "react";

import { MemberShell } from "@/components/layout/member-shell";
import { appConfig } from "@/config";
import { AccountMenu } from "@/features/auth/components/account-menu";
import { offlineAccountTag } from "@/lib/offline-account";
import { PrefetchBoundary } from "@/lib/react-query-server";

import { tripQueries } from "../api/queries";
import { TripDialogsProvider, TripListMobileActions } from "../components/list/trip-dialogs";
import { TripListSkeleton } from "../components/list/trip-list-skeleton";
import { TripListView } from "../components/list/trip-list-view";
import { createTripsContext } from "../server/context";

/**
 * Loads the list on the server into React Query; the view finds it cached.
 * Everything that can fail (session, membership, database) runs inside the
 * prefetch, so a failure falls back to loading in the browser instead of the
 * error page.
 */
function PrefetchedTripList({ offlineTag }: { offlineTag: string }) {
  return (
    <PrefetchBoundary
      prefetch={async (queryClient) => {
        const { service, viewer } = await createTripsContext();

        // The key must equal the browser's (`tripQueries.list()`), which is
        // per session, not per viewer argument.

        await queryClient.prefetchQuery({ queryFn: () => service.listTrips(viewer), queryKey: tripQueries.list().queryKey });
      }}
    >
      <TripListView offlineTag={offlineTag} />
    </PrefetchBoundary>
  );
}

/**
 * Member home: the workspace's trips, with create, import, duplicate and
 * delete. `appConfig.dataLoading.tripList` decides who loads the list: the
 * server while rendering (streamed behind a skeleton) or the browser.
 */
export function TripListPage({ email, userId }: { email: string, userId: string }) {
  const offlineTag = offlineAccountTag(userId);
  const list = appConfig.dataLoading.tripList === "server"
    ? (
      <Suspense fallback={<TripListSkeleton />}>
        <PrefetchedTripList offlineTag={offlineTag} />
      </Suspense>
    )
    : <TripListView offlineTag={offlineTag} />;

  return (
    <TripDialogsProvider>
      <MemberShell accountActions={<AccountMenu email={email} />} mobileActions={<TripListMobileActions />}>
        {list}
      </MemberShell>
    </TripDialogsProvider>
  );
}

import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { MemberShell } from "@/components/layout/member-shell";
import { appConfig } from "@/config";
import { AccountMenu } from "@/features/auth/components/account-menu";
import { NoAccessPage } from "@/features/auth/pages/no-access";
import { getMemberAccess } from "@/features/auth/server/context";
import { PrefetchBoundary } from "@/lib/react-query-server";
import { createClient } from "@/lib/supabase/server";
import { routes } from "@/utils/routes";

import { tripQueries } from "../api/queries";
import { ModeSwitch } from "../components/shell/mode-switch";
import { PlanModeStrip } from "../components/shell/plan-mode-strip";
import { TripBottomBar } from "../components/shell/trip-bottom-bar";
import { TripShell } from "../components/shell/trip-shell";
import { TripShellSkeleton } from "../components/shell/trip-shell-states";
import { createTripsContext } from "../server/context";
import { isTripNotFound } from "../server/errors";

import type { TripLayout as Layout } from "../components/shell/use-trip-page";
import type { ReactNode } from "react";

const tripIdSchema = z.uuid();

type TripLayoutProps = {
  tripId: string,
  layout: Layout,
  children: ReactNode
};

/**
 * Every page of a trip, in the Plan or the Travel layout. Members only for
 * now (share links get their own entry in WP10). The trip loads once here:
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

  const shell = <TripShell layout={layout} tripId={tripId}>{children}</TripShell>;

  return (
    <MemberShell
      accountActions={<AccountMenu email={access.email} />}
      actions={<ModeSwitch layout={layout} tripId={tripId} />}
      banner={layout === "plan" ? <PlanModeStrip tripId={tripId} /> : undefined}
      mobileActions={<TripBottomBar layout={layout} tripId={tripId} />}
    >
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
    </MemberShell>
  );
}

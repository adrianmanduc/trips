import "server-only";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { authorize } from "@/features/access/authorize";
import { NoAccessPage } from "@/features/auth/pages/no-access";
import { getMemberAccess } from "@/features/auth/server/context";
import { MapSettingsProvider } from "@/features/trips/components/map/map-settings";
import { NAV_ITEM_CLASS } from "@/features/trips/components/shell/nav-styles";
import { TripFrameProvider } from "@/features/trips/components/shell/trip-frame";
import { TripShell } from "@/features/trips/components/shell/trip-shell";
import { TripChrome } from "@/features/trips/pages/trip-chrome";
import { todayPath } from "@/features/trips/pages/trip-today";
import { createTripsContext } from "@/features/trips/server/context";
import { isTripNotFound } from "@/features/trips/server/errors";
import { getMapSettings } from "@/features/trips/server/map-settings";
import { createClient } from "@/lib/supabase/server";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import { ExitPreviewLink, PreviewBanner, PreviewMarker } from "../components/preview-marker";
import { shareAccessLevelSchema } from "../schema/requests";

import type { ShareAccessLevel } from "@/features/access/permissions";
import type { Viewer } from "@/features/access/viewer";
import type { ReactNode } from "react";

/** Stands in for a link id: a preview viewer is never resolved from, or written to, any link. */
const PREVIEW_LINK_ID = "preview";

const tripIdSchema = z.uuid();

/** The level named in the address, or the not-found page. */
function levelOf(accessLevel: string): ShareAccessLevel {
  const level = shareAccessLevelSchema.safeParse(accessLevel);

  if (!level.success) {
    notFound();
  }

  return level.data;
}

/**
 * The viewer a preview reads the trip as: a share-link viewer at `level`,
 * for a planner who manages the trip's links. Synthetic: no link exists or
 * is needed. Anyone else gets the not-found page.
 */
async function previewViewer(tripId: string, level: ShareAccessLevel) {
  const { service, viewer } = await createTripsContext();

  try {
    authorize(viewer, "trip.share.manage", tripId);
  } catch {
    notFound();
  }

  const asViewer: Viewer = {
    accessLevel: level, kind: "link", linkId: PREVIEW_LINK_ID, tripId, workspaceId: viewer.workspaceId,
  };

  return { asViewer, service };
}

/**
 * Preview as viewer (`/trips/<id>/preview/<level>/travel/…`): every page of
 * the trip exactly as a share link at this level serves it, for planners
 * checking a link before they send it. Built like `ShareTripLayout`: the trip
 * is read on the server through the link viewer's projection and handed to
 * the shell in a `TripFrame`, so every page and every link inside stays in
 * the preview and nothing private reaches a Highlights preview's pages. A
 * marker that stays on screen says it is a preview and leads back to Settings.
 */
export async function TripPreviewLayout({ accessLevel, children, tripId }: { tripId: string, accessLevel: string, children: ReactNode }) {
  const level = levelOf(accessLevel);
  const access = await getMemberAccess(await createClient());

  if (access.status === "signed-out") {
    redirect(`${routes.signIn}?redirectTo=${encodeURIComponent(routes.tripPreview(tripId, level))}`);
  }

  if (access.status === "forbidden") {
    return <NoAccessPage email={access.email} />;
  }

  if (!tripIdSchema.safeParse(tripId).success) {
    notFound();
  }

  const { asViewer, service } = await previewViewer(tripId, level);
  const model = await service.getTrip(asViewer, tripId).catch((error: unknown) => {
    if (isTripNotFound(error)) {
      notFound();
    }

    throw error;
  });
  const base = routes.tripPreviewBase(tripId, level);

  return (
    <TripFrameProvider
      value={{
        base,
        menuItems: <ExitPreviewLink className={cn(NAV_ITEM_CLASS, "w-full text-foreground/80")} tripId={tripId} />,
        model,
      }}
    >
      <TripChrome
        accountActions={null}
        banner={<PreviewBanner level={level} />}
        layout="travel"
        logoHref={routes.pageUnder(base, "travel")}
        tripId={tripId}
      >
        {/* The planner's own map access: a preview is not a link, so it has no link endpoint to ask. */}
        <MapSettingsProvider value={getMapSettings({ accessPath: routes.tripMapAccess(tripId), onDemand: true })}>
          <TripShell layout="travel" tripId={tripId}>{children}</TripShell>
        </MapSettingsProvider>
        <PreviewMarker level={level} tripId={tripId} />
      </TripChrome>
    </TripFrameProvider>
  );
}

/** `…/preview/<level>/travel/today`: where a link at this level opens (today's day during the trip, else the Summary). */
export async function redirectPreviewToToday(tripId: string, accessLevel: string): Promise<never> {
  const level = levelOf(accessLevel);
  const base = routes.tripPreviewBase(tripId, level);
  let target = routes.pageUnder(base, "travel");

  if (tripIdSchema.safeParse(tripId).success) {
    try {
      const { service, viewer } = await createTripsContext();

      authorize(viewer, "trip.share.manage", tripId);
      target = await todayPath({
        base,
        service,
        tripId,
        viewer: {
          accessLevel: level, kind: "link", linkId: PREVIEW_LINK_ID, tripId, workspaceId: viewer.workspaceId,
        },
      });
    } catch {
      // No member context, or not a planner: the Summary's layout handles sign-in and access.
    }
  }

  redirect(target);
}

/** For pages that exist in the complete trip only (Resources, the Budget), as `requireFullTrip` does for links. */
export function requireFullPreview(accessLevel: string): void {
  if (levelOf(accessLevel) !== "full") {
    notFound();
  }
}

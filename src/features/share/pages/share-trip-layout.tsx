import "server-only";

import { notFound, redirect } from "next/navigation";

import { MapSettingsProvider } from "@/features/trips/components/map/map-settings";
import { NAV_ITEM_CLASS } from "@/features/trips/components/shell/nav-styles";
import { TripFrameProvider } from "@/features/trips/components/shell/trip-frame";
import { TripShell } from "@/features/trips/components/shell/trip-shell";
import { TripChrome } from "@/features/trips/pages/trip-chrome";
import { todayPath } from "@/features/trips/pages/trip-today";
import { createTripServiceFor } from "@/features/trips/server/context";
import { isTripNotFound } from "@/features/trips/server/errors";
import { getMapSettings } from "@/features/trips/server/map-settings";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import { LockForm } from "../components/lock-form";
import { ViewerDownloadLink } from "../components/viewer-download-link";
import { canonicalLinkId, resolveLinkViewer } from "../server/link-access";

import type { LinkViewer } from "../server/link-access";
import type { ShareLinkState } from "../server/link-session";
import type { TripLayout } from "@/features/trips/components/shell/use-trip-page";
import type { ReactNode } from "react";

/**
 * Whether viewers are offered the trip as a file. Off for now: the link is
 * hidden, while `/share/<linkId>/download` and `ViewerDownloadLink` stay.
 */
const SHOW_VIEWER_DOWNLOAD = false;

/** The header's viewer actions (Download, Lock) as icon buttons. */
const HEADER_ACTION_CLASS = "touch-target relative size-9 justify-center rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The viewer for a shared trip's page, or a redirect to the gate: no
 * session, a stale one, or another spelling of the link id (the gate sends
 * that to the canonical address).
 */
async function requireViewer(rawLinkId: string): Promise<LinkViewer> {
  const linkId = canonicalLinkId(rawLinkId);
  const viewer = linkId === rawLinkId && linkId ? await resolveLinkViewer(linkId) : null;

  if (!viewer) {
    redirect(routes.shareGate(linkId ?? encodeURIComponent(rawLinkId)));
  }

  return viewer;
}

/**
 * Every page of a shared trip (`/share/<linkId>/{plan,travel}/…`): the same
 * pages members see, read-only. The trip is loaded here on the server through
 * the viewer's projection and handed to the shell in a `TripFrame`, so a
 * Highlights viewer never receives private data and nothing is cached in the
 * browser.
 */
export async function ShareTripLayout({ children, layout, linkId: rawLinkId }: { linkId: string, layout: TripLayout, children: ReactNode }) {
  const viewer = await requireViewer(rawLinkId);
  const { linkId, tripId } = viewer;
  const model = await createTripServiceFor(viewer.workspaceId).getTrip(viewer, tripId).catch((error: unknown) => {
    if (isTripNotFound(error)) {
      notFound();
    }

    throw error;
  });

  return (
    <TripFrameProvider
      value={{
        base: routes.shareBase(linkId),
        menuItems: (
          <>
            {/* Download hidden for now (`SHOW_VIEWER_DOWNLOAD`); the route still works. */}
            {SHOW_VIEWER_DOWNLOAD && <ViewerDownloadLink className={cn(NAV_ITEM_CLASS, "text-foreground/80")} linkId={linkId} />}
            <LockForm className={cn(NAV_ITEM_CLASS, "w-full text-foreground/80")} linkId={linkId} />
          </>
        ),
        model,
      }}
    >
      <TripChrome
        accountActions={(
          <div className="flex items-center gap-1">
            {SHOW_VIEWER_DOWNLOAD && <ViewerDownloadLink iconOnly className={HEADER_ACTION_CLASS} linkId={linkId} />}
            <LockForm iconOnly className={HEADER_ACTION_CLASS} linkId={linkId} />
          </div>
        )}
        layout={layout}
        logoHref={routes.shareTravel(linkId)}
        tripId={tripId}
      >
        {/* No map key in any page: a viewer's page asks for it when they press "Show map" (see `openSharedMap`). */}
        <MapSettingsProvider value={getMapSettings({ accessPath: routes.shareMap(linkId), onDemand: true })}>
          <TripShell layout={layout} tripId={tripId}>{children}</TripShell>
        </MapSettingsProvider>
      </TripChrome>
    </TripFrameProvider>
  );
}

/** Where a viewer's trip opens: today's day while the trip is in progress, else the Summary. */
export async function viewerTodayPath(viewer: LinkViewer): Promise<string> {
  return todayPath({
    base: routes.shareBase(viewer.linkId), service: createTripServiceFor(viewer.workspaceId), tripId: viewer.tripId, viewer,
  });
}

/** Where a just-unlocked link opens, straight to today's day (one redirect, not two). */
export function unlockedLinkLanding(link: ShareLinkState): Promise<string> {
  return viewerTodayPath({
    accessLevel: link.accessLevel, kind: "link", linkId: link.linkId, tripId: link.tripId, workspaceId: link.workspaceId,
  });
}

/** `/share/<linkId>/travel/today`: today's day while the trip is in progress, else the Summary. */
export async function redirectViewerToToday(rawLinkId: string): Promise<never> {
  redirect(await viewerTodayPath(await requireViewer(rawLinkId)));
}

/**
 * For pages that exist in the complete trip only (Resources, the Budget):
 * they are never part of Highlights, so the page doesn't exist for those viewers.
 */
export async function requireFullTrip(rawLinkId: string): Promise<void> {
  if ((await requireViewer(rawLinkId)).accessLevel !== "full") {
    notFound();
  }
}

import "server-only";

import { notFound, redirect } from "next/navigation";

import { MemberShell } from "@/components/layout/member-shell";
import { LockForm } from "@/features/trips/components/shell/lock-form";
import { ModeSwitch } from "@/features/trips/components/shell/mode-switch";
import { PlanModeStrip } from "@/features/trips/components/shell/plan-mode-strip";
import { TripBottomBar } from "@/features/trips/components/shell/trip-bottom-bar";
import { TripFrameProvider } from "@/features/trips/components/shell/trip-frame";
import { TripShell } from "@/features/trips/components/shell/trip-shell";
import { createTripServiceFor } from "@/features/trips/server/context";
import { isTripNotFound } from "@/features/trips/server/errors";
import { routes } from "@/utils/routes";

import { resolveLinkViewer } from "../server/link-access";

import type { TripLayout } from "@/features/trips/components/shell/use-trip-page";
import type { ReactNode } from "react";

/**
 * Every page of a shared trip (`/share/<linkId>/{plan,travel}/…`): the same
 * pages members see, read-only. The viewer comes from the link's signed
 * session (none, or a stale one, goes back to the gate), and the trip is
 * loaded here on the server through the viewer's projection, so a Highlights
 * viewer never receives private data and nothing is cached in the browser.
 */
export async function ShareTripLayout({ children, layout, linkId }: { linkId: string, layout: TripLayout, children: ReactNode }) {
  const viewer = await resolveLinkViewer(linkId);

  if (!viewer) {
    redirect(routes.shareGate(linkId));
  }

  const model = await createTripServiceFor(viewer.workspaceId).getTrip(viewer, viewer.tripId).catch((error: unknown) => {
    if (isTripNotFound(error)) {
      notFound();
    }

    throw error;
  });

  return (
    <TripFrameProvider value={{ base: routes.shareBase(linkId), linkId, model }}>
      <MemberShell
        accountActions={(
          <LockForm
            iconOnly
            className="touch-target relative size-9 justify-center rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            linkId={linkId}
          />
        )}
        actions={<ModeSwitch layout={layout} tripId={viewer.tripId} />}
        banner={layout === "plan" ? <PlanModeStrip tripId={viewer.tripId} /> : undefined}
        logoHref={routes.shareTravel(linkId)}
        mobileActions={<TripBottomBar layout={layout} tripId={viewer.tripId} />}
      >
        <TripShell layout={layout} tripId={viewer.tripId}>{children}</TripShell>
      </MemberShell>
    </TripFrameProvider>
  );
}

/** `/share/<linkId>/travel/today`: today's day while the trip is in progress, else the Summary. */
export async function redirectViewerToToday(linkId: string): Promise<never> {
  let target = routes.pageUnder(routes.shareBase(linkId), "travel");
  const viewer = await resolveLinkViewer(linkId);

  if (!viewer) {
    redirect(routes.shareGate(linkId));
  }

  try {
    const { section } = await createTripServiceFor(viewer.workspaceId).getToday(viewer, viewer.tripId);

    if (section) {
      target = routes.pageUnder(routes.shareBase(linkId), "travel", `days/${section.id}`);
    }
  } catch {
    // Falls back to the Summary, which shows the layout's own outcome.
  }

  redirect(target);
}

/** Resources are never part of Highlights: the page doesn't exist for those viewers. */
export async function requireResources(linkId: string): Promise<void> {
  const viewer = await resolveLinkViewer(linkId);

  if (viewer && viewer.accessLevel !== "full") {
    notFound();
  }
}

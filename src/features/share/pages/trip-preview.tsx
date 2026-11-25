import "server-only";

import { notFound } from "next/navigation";

import { authorize } from "@/features/access/authorize";
import { createTripsContext } from "@/features/trips/server/context";

import { TripPreview } from "../components/trip-preview";
import { shareAccessLevelSchema } from "../schema/requests";

import type { Viewer } from "@/features/access/viewer";

/** Stands in for a link id: a preview viewer is never resolved from, or written to, any link. */
const PREVIEW_LINK_ID = "preview";

/**
 * Preview as viewer: the trip read through the same projection a share link
 * at this level gets, for planners who manage the trip's links. The viewer is
 * synthetic: no link exists or is needed.
 */
export async function TripPreviewPage({ params }: { params: Promise<{ tripId: string, accessLevel: string }> }) {
  const { accessLevel, tripId } = await params;
  const level = shareAccessLevelSchema.safeParse(accessLevel);

  if (!level.success) {
    notFound();
  }

  const { service, viewer } = await createTripsContext();
  authorize(viewer, "trip.share.manage", tripId);

  const asViewer: Viewer = {
    accessLevel: level.data, kind: "link", linkId: PREVIEW_LINK_ID, tripId, workspaceId: viewer.workspaceId,
  };

  return <TripPreview level={level.data} model={await service.getTrip(asViewer, tripId)} />;
}

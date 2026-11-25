import "server-only";

import { NextResponse } from "next/server";

import { createTripServiceFor } from "@/features/trips/server/context";
import { isTripNotFound } from "@/features/trips/server/errors";
import { routes } from "@/utils/routes";

import { SHARE_RESPONSE_HEADERS } from "./headers";
import { canonicalLinkId, resolveLinkViewer } from "./link-access";

import type { LinkViewer } from "./link-access";

type TripExporter = (viewer: LinkViewer) => Promise<{ document: unknown, filename: string }>;

const exportWithService: TripExporter = (viewer) =>
  createTripServiceFor(viewer.workspaceId).exportForViewer(viewer, viewer.tripId);

/**
 * `GET /share/<linkId>/download`: the shared trip as a file, exactly as this
 * viewer sees it (a Highlights file holds no private content). Needs the
 * link's session like every shared page; without one, or at another spelling
 * of the link id, it goes to the gate.
 */
export async function downloadSharedTrip(
  request: Request,
  rawLinkId: string,
  exportTrip: TripExporter = exportWithService,
): Promise<NextResponse> {
  const linkId = canonicalLinkId(rawLinkId);
  const viewer = linkId === rawLinkId && linkId ? await resolveLinkViewer(linkId) : null;

  if (!viewer) {
    const response = NextResponse.redirect(new URL(routes.shareGate(linkId ?? encodeURIComponent(rawLinkId)), request.url), 303);

    for (const [name, value] of Object.entries(SHARE_RESPONSE_HEADERS)) {
      response.headers.set(name, value);
    }

    return response;
  }

  try {
    const { document, filename } = await exportTrip(viewer);

    return new NextResponse(`${JSON.stringify(document, null, 2)}\n`, {
      headers: {
        ...SHARE_RESPONSE_HEADERS,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Type": "application/json; charset=utf-8",
      },
    });
  } catch (error) {
    if (isTripNotFound(error)) {
      return new NextResponse(null, { headers: SHARE_RESPONSE_HEADERS, status: 404 });
    }

    throw error;
  }
}

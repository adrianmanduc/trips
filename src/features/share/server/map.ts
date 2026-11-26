import "server-only";

import { NextResponse } from "next/server";

import { createTripServiceFor } from "@/features/trips/server/context";
import { MapAccessError, isTripNotFound } from "@/features/trips/server/errors";
import { ApiError } from "@/lib/api/errors";
import { enforceRateLimit, getClientIp } from "@/lib/api/rate-limit";
import { isSameOriginRequest } from "@/lib/api/request";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";

import { SHARE_RESPONSE_HEADERS } from "./headers";
import { canonicalLinkId, resolveLinkViewer } from "./link-access";

import type { LinkViewer } from "./link-access";
import type { MapAccess } from "@/features/trips/types";

type MapOpener = (viewer: LinkViewer) => Promise<MapAccess>;

const openWithService: MapOpener = (viewer) => createTripServiceFor(viewer.workspaceId).openMap(viewer, viewer.tripId);

const answer = (status: number, body: unknown = null) => (body === null
  ? new NextResponse(null, { headers: SHARE_RESPONSE_HEADERS, status })
  : NextResponse.json(body, { headers: SHARE_RESPONSE_HEADERS, status }));

/**
 * `POST /share/<linkId>/map`: what the browser needs to draw the shared
 * trip's map (the map key), asked for when the viewer presses "Show map".
 * Needs the link's session like every shared page, so the gate and anyone
 * without the password get no key. Each answer is one counted map load
 * against the link's own and all links' daily caps: past one it is 429
 * `map_limit` and no key. Only this site's own pages may ask, and one
 * address only so often per link: past the cap a request is still work for
 * the database, which a loop must not be able to pile up.
 */
export async function openSharedMap(
  request: Request,
  rawLinkId: string,
  openMap: MapOpener = openWithService,
): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return answer(HTTP_STATUS_CODES.FORBIDDEN);
  }

  const linkId = canonicalLinkId(rawLinkId);
  const viewer = linkId === rawLinkId && linkId ? await resolveLinkViewer(linkId) : null;

  if (!viewer) {
    return answer(HTTP_STATUS_CODES.UNAUTHORIZED);
  }

  try {
    await enforceRateLimit("write", `${linkId}:${getClientIp(request)}`, "share-map");

    return answer(200, { data: await openMap(viewer) });
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS_CODES.TOO_MANY_REQUESTS) {
      return new NextResponse(null, { headers: { ...SHARE_RESPONSE_HEADERS, ...error.headers }, status: error.status });
    }

    if (error instanceof MapAccessError) {
      return error.reason === "limit"
        ? answer(HTTP_STATUS_CODES.TOO_MANY_REQUESTS, { details: { code: "map_limit" }, error: "The map is paused" })
        : answer(HTTP_STATUS_CODES.SERVICE_UNAVAILABLE, { details: { code: "map_unavailable" }, error: "The map is unavailable" });
    }

    if (isTripNotFound(error)) {
      return answer(HTTP_STATUS_CODES.NOT_FOUND);
    }

    throw error;
  }
}

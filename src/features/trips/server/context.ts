import "server-only";

import { getFormatter } from "next-intl/server";

import { resolveMemberViewer } from "@/features/access/server/resolve-viewer";
import { createAdminClient } from "@/lib/supabase/admin";

import { toApiError } from "./errors";
import { getMapAccess } from "./map-settings";
import { createPlacesLookup } from "./places-lookup";
import { createTripsRepository } from "./repository";
import { createUsageMeter, placeLookupLimits } from "./usage";
import { createTripService } from "./use-cases";

import type { NewDayTitle } from "./use-cases";

/**
 * Route context for member trip routes: the signed-in workspace member as a
 * Viewer (401 without a session, 403 for an account in no workspace) and the
 * trip service scoped to their workspace on the service role. Share-link
 * viewers get their own context in WP10.
 */
export async function createTripsContext() {
  const viewer = await resolveMemberViewer();
  const client = createAdminClient();
  const usage = createUsageMeter(client);

  return {
    service: createTripService({
      mapAccess: getMapAccess,
      // Only here: place lookups are for members in the web app, each one counted for their workspace.
      places: createPlacesLookup({ claim: (kind) => usage.claim(kind, placeLookupLimits(kind, viewer.workspaceId)) }),
      repository: createTripsRepository(client, viewer.workspaceId),
      usage,
    }),
    userId: viewer.userId,
    viewer,
  };
}

/**
 * The trip service for one workspace, for viewers resolved elsewhere (a
 * share-link viewer, by the share feature). Use-cases still authorize the
 * viewer: a link only ever reaches its own trip. It has no place lookups,
 * so nothing reached this way can call Google's Places API.
 */
export function createTripServiceFor(workspaceId: string) {
  const client = createAdminClient();

  return createTripService({
    mapAccess: getMapAccess,
    repository: createTripsRepository(client, workspaceId),
    usage: createUsageMeter(client),
  });
}

/** Shared `routeHandler` options for member trip routes: their context and error mapping. */
export const memberTripRoute = { createContext: createTripsContext, mapError: toApiError } as const;

/** Title for days the app creates, e.g. "Sat, 1 Mar", in the request locale. */
export async function createNewDayTitle(): Promise<NewDayTitle> {
  const format = await getFormatter();

  // Noon UTC keeps the calendar date stable whatever the server's zone.
  return (date) => format.dateTime(new Date(`${date}T12:00:00Z`), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    weekday: "short",
  });
}

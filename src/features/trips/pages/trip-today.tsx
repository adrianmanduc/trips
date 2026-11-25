import "server-only";

import { redirect } from "next/navigation";
import { z } from "zod";

import { routes } from "@/utils/routes";

import { createTripsContext } from "../server/context";

import type { TripService } from "../server/use-cases";
import type { Viewer } from "@/features/access/viewer";

/**
 * Where Travel mode opens under `base`: today's day while the trip is in
 * progress (in the trip's time zone); before or after the trip, or for an
 * undated one, the Summary. Access and missing trips are the layout's job:
 * any failure here falls back to the Summary, which shows the layout's own
 * outcome. Shared by members (`/trips/<id>`) and share-link viewers
 * (`/share/<linkId>`).
 */
export async function todayPath({
  base, service, tripId, viewer,
}: { base: string, service: TripService, viewer: Viewer, tripId: string }): Promise<string> {
  try {
    const { section } = await service.getToday(viewer, tripId);

    if (section) {
      return routes.pageUnder(base, "travel", `days/${section.id}`);
    }
  } catch {
    // Falls back to the Summary.
  }

  return routes.pageUnder(base, "travel");
}

/** `/trips/<id>/travel/today` for a member. */
export async function redirectToToday(tripId: string): Promise<never> {
  if (!z.uuid().safeParse(tripId).success) {
    redirect(routes.tripPage(tripId, "travel"));
  }

  let target = routes.tripPage(tripId, "travel");

  try {
    const { service, viewer } = await createTripsContext();
    target = await todayPath({
      base: routes.tripBase(tripId), service, tripId, viewer,
    });
  } catch {
    // No member context: the Summary's layout handles sign-in and access.
  }

  redirect(target);
}

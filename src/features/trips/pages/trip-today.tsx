import "server-only";

import { redirect } from "next/navigation";
import { z } from "zod";

import { routes } from "@/utils/routes";

import { createTripsContext } from "../server/context";

/**
 * `/trips/<id>/travel/today`: where Travel mode opens. While the trip is in
 * progress it goes to today's day (in the trip's time zone); before or after
 * the trip, or for an undated one, to the Summary. Access and missing trips
 * are the layout's job: any failure here just falls back to the Summary,
 * which shows the layout's own outcome.
 */
export async function redirectToToday(tripId: string): Promise<never> {
  let target = routes.tripPage(tripId, "travel");

  if (z.uuid().safeParse(tripId).success) {
    try {
      const { service, viewer } = await createTripsContext();
      const { section } = await service.getToday(viewer, tripId);

      if (section) {
        target = routes.tripTravelDay(tripId, section.id);
      }
    } catch {
      // Falls back to the Summary.
    }
  }

  redirect(target);
}

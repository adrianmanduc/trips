import { routes } from "@/utils/routes";

import { MEMBER_SETTINGS_GUIDES, guidesFor } from "../shell/trip-guides";

import type { TripView } from "../../domain/trip-days";

/**
 * Every page "Save for offline" keeps for a member's trip: the trip list (the
 * home-screen app opens there), then the trip in Travel: its Summary, each
 * guide it has, its Settings (a member's Resources live there) and every day.
 * Plan pages are kept only once opened. The Map is left out: the map itself
 * can't be kept, so its page has nothing to read. Resources is left out too:
 * for members its page only forwards to Settings.
 */
export function offlinePagesFor(tripId: string, trip: TripView): string[] {
  return [
    routes.home,
    ...guidesFor(trip)
      .filter((guide) => guide.key !== "map" && !MEMBER_SETTINGS_GUIDES.includes(guide.key))
      .map((guide) => routes.tripPage(tripId, "travel", guide.page)),
    routes.tripPage(tripId, "travel", "settings"),
    ...trip.sections.map((section) => routes.tripPage(tripId, "travel", `days/${section.id}`)),
  ];
}

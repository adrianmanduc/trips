"use client";

import { usePathname } from "next/navigation";

import { routes } from "@/utils/routes";

export type TripLayout = "plan" | "travel";

/**
 * Where the browser is within a trip: the page after `/trips/<id>/<layout>/`
 * ("" for the summary, "itinerary", `days/<id>`, ...), and links to any page.
 */
export function useTripPage(tripId: string, layout: TripLayout) {
  const pathname = usePathname();
  const base = routes.tripPage(tripId, layout);
  const page = pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\/|\/$/g, "") : "";

  return {
    href: (target: string, targetLayout: TripLayout = layout) => routes.tripPage(tripId, targetLayout, target),
    isCurrent: (target: string) => page === target,
    page,
  };
}

"use client";

import { usePathname } from "next/navigation";

import { routes } from "@/utils/routes";

import { useTripBase } from "./trip-frame";

export type TripLayout = "plan" | "travel";

/**
 * Where the browser is within a trip: the page after `<base>/<layout>/`
 * ("" for the summary, "itinerary", `days/<id>`, ...), and links to any page.
 * The base is a member's `/trips/<id>` or a share-link viewer's
 * `/share/<linkId>` (see `TripFrame`).
 */
export function useTripPage(tripId: string, layout: TripLayout) {
  const pathname = usePathname();
  const base = useTripBase(tripId);
  const layoutBase = routes.pageUnder(base, layout);
  const page = pathname.startsWith(layoutBase) ? pathname.slice(layoutBase.length).replace(/^\/|\/$/g, "") : "";

  return {
    href: (target: string, targetLayout: TripLayout = layout) => routes.pageUnder(base, targetLayout, target),
    isCurrent: (target: string) => page === target,
    page,
  };
}

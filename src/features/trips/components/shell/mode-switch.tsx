"use client";

import { MapIcon, PencilRulerIcon } from "lucide-react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { useTripFrame } from "./trip-frame";
import { useTripPage } from "./use-trip-page";

import type { TripLayout } from "./use-trip-page";

/** Pages that exist only in the Plan layout; switching from them opens the Travel summary. */
const PLAN_ONLY = ["preview"];

/**
 * Where switching to another layout leads: the same page, or the summary when
 * the page exists only in Plan.
 */
export function useLayoutSwitch(tripId: string, layout: TripLayout) {
  const { href, page } = useTripPage(tripId, layout);
  const shared = PLAN_ONLY.some((planPage) => page === planPage || page.startsWith(`${planPage}/`)) ? "" : page;

  return (target: TripLayout) => href(target === layout ? page : shared, target);
}

/**
 * Plan / Travel. Two links styled as a segmented control: switching keeps the
 * page you are on (day 4 in Plan opens day 4 in Travel). Layouts change
 * arrangement, never permissions. Share-link viewers (a framed trip) stay in
 * the layout their link opens and see no switch.
 */
export function ModeSwitch({ layout, tripId }: { tripId: string, layout: TripLayout }) {
  const t = useText("trips.trip.layout");
  const switchHref = useLayoutSwitch(tripId, layout);
  const isViewer = useTripFrame() !== null;

  if (isViewer) {
    return null;
  }

  const option = (target: TripLayout, Icon: typeof MapIcon) => {
    const isCurrent = target === layout;

    return (
      <Link
        aria-current={isCurrent ? "page" : undefined}
        className={cn(
          `
            touch-target relative inline-flex min-h-8 items-center gap-1.5 rounded-sm px-3 text-sm font-medium transition-colors
            outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none
          `,
          isCurrent ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
        )}
        href={switchHref(target)}
      >
        <Icon aria-hidden="true" className="size-4" />
        {t(target)}
      </Link>
    );
  };

  return (
    <nav aria-label={t("label")} className="inline-flex items-center rounded-md border border-border bg-muted p-0.5">
      {option("plan", PencilRulerIcon)}
      {option("travel", MapIcon)}
    </nav>
  );
}

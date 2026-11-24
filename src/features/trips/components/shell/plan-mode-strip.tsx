"use client";

import { MapIcon, PencilRulerIcon } from "lucide-react";

import { Link } from "@/components/ui/link";
import { useCachedQueryData } from "@/hooks/use-cached-query-data";
import { useText } from "@/hooks/use-text";

import { tripQueries } from "../../api/queries";

import { useLayoutSwitch } from "./mode-switch";
import { canEdit } from "./trip-context";

import type { TripReadModel } from "../../types";

/**
 * A full-width strip above the site header saying you're in Plan mode, where
 * the trip is edited, with one tap to the read-only Travel layout (same
 * page). It reads the trip the shell loads (never fetching itself) to say
 * whether edits are on. Travel shows no strip: it stays clean for use on the
 * road, and the header's Plan/Travel switch shows which is on.
 */
export function PlanModeStrip({ tripId }: { tripId: string }) {
  const t = useText("trips.trip.planMode");
  const switchHref = useLayoutSwitch(tripId, "plan");
  const model = useCachedQueryData<TripReadModel>(tripQueries.detail(tripId).queryKey);

  return (
    <div className="border-b border-brand/25 bg-brand-subtle" role="note">
      <div className="container mx-auto flex items-center gap-3 px-4 py-1.5 text-sm sm:px-5">
        <PencilRulerIcon aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
        <p className="min-w-0 flex-1 truncate">
          <span className="font-semibold">{t("title")}</span>
          {model && <span className="hidden text-foreground/75 sm:inline">{` · ${canEdit(model) ? t("editing") : t("viewing")}`}</span>}
        </p>
        <Link
          className={`
            inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md text-sm font-medium text-brand-text underline-offset-4
            outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9
          `}
          href={switchHref("travel")}
        >
          <MapIcon aria-hidden="true" className="size-4" />
          {t("toTravel")}
        </Link>
      </div>
    </div>
  );
}

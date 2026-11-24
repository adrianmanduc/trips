"use client";

import { MapIcon, PencilRulerIcon } from "lucide-react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";

import { useLayoutSwitch } from "./mode-switch";

/**
 * Says you're in Plan mode, where the trip is edited, with one tap to the
 * read-only Travel layout (same page). Travel shows no strip: it stays clean
 * for use on the road, and the header's Plan/Travel switch shows which is on.
 */
export function PlanModeStrip({ canEdit, tripId }: { tripId: string, canEdit: boolean }) {
  const t = useText("trips.trip.planMode");
  const switchHref = useLayoutSwitch(tripId, "plan");

  return (
    <div className="mb-5 flex items-center gap-3 rounded-xl border border-brand/25 bg-brand-subtle px-3 py-2 text-sm sm:px-4" role="note">
      <PencilRulerIcon aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{t("title")}</span>
        <span className="hidden text-foreground/75 sm:inline">{` · ${canEdit ? t("editing") : t("viewing")}`}</span>
      </p>
      <Link
        className={`
          inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md text-sm font-medium text-brand-text underline-offset-4
          outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0
        `}
        href={switchHref("travel")}
      >
        <MapIcon aria-hidden="true" className="size-4" />
        {t("toTravel")}
      </Link>
    </div>
  );
}

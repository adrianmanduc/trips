"use client";

import { ChevronLeftIcon, EyeIcon } from "lucide-react";

import { Link } from "@/components/ui/link";
import { TripProvider, useTripContext } from "@/features/trips/components/shell/trip-context";
import { SummaryView } from "@/features/trips/components/views/summary-view";
import { describeTripDays } from "@/features/trips/domain/trip-days";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import type { ShareAccessLevel } from "@/features/access/permissions";
import type { TripReadModel } from "@/features/trips/types";

/**
 * The trip's Summary as a share-link viewer at `level` sees it. Only the page
 * content reads the projected trip (private details, resources and edit
 * controls appear as they would for that viewer); the sidebar and phone bar
 * around it are still the planner's own.
 */
export function TripPreview({ level, model }: { level: ShareAccessLevel, model: TripReadModel }) {
  const t = useText("trips.share");
  const { tripId } = useTripContext();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 rounded-2xl border border-brand/25 bg-brand-subtle px-4 py-3 sm:flex-row sm:items-center sm:gap-4" role="note">
        <p className="flex min-w-0 flex-1 items-start gap-2 text-sm">
          <EyeIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-text" />
          <span>
            <span className="font-semibold">{t("previewBanner.title", { level: t(`level.${level}`) })}</span>
            {" "}
            {t(`previewBanner.${level}`)}
          </span>
        </p>
        <Link
          className={`
            touch-target relative inline-flex shrink-0 items-center gap-1 self-start rounded-md text-sm font-medium text-brand-text outline-none
            hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:self-auto
          `}
          href={routes.tripPage(tripId, "plan", "settings")}
        >
          <ChevronLeftIcon aria-hidden="true" className="size-4" />
          {t("previewBanner.back")}
        </Link>
      </div>
      {/* Travel, as viewers open it; it has no edit controls for anyone. */}
      <TripProvider value={{ days: describeTripDays(model.trip, model.today), layout: "travel", model, tripId }}>
        <SummaryView />
      </TripProvider>
    </div>
  );
}

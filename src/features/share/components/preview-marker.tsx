"use client";

import { EyeIcon, XIcon } from "lucide-react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import type { ShareAccessLevel } from "@/features/access/permissions";

/** Leaves a preview: back to the trip's Settings, where share links are managed. */
export function ExitPreviewLink({ className, tripId }: { tripId: string, className?: string }) {
  const t = useText("trips.share.previewBanner");

  return (
    <Link className={cn("inline-flex items-center gap-2", className)} href={routes.tripPage(tripId, "plan", "settings")}>
      <XIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      {t("exit")}
    </Link>
  );
}

/**
 * What a preview is, in a strip above the header. It scrolls away with the
 * page; `PreviewMarker` is the part that stays.
 */
export function PreviewBanner({ level }: { level: ShareAccessLevel }) {
  const t = useText("trips.share");

  return (
    <div className="border-b border-brand/25 bg-brand-subtle" role="note">
      <p className="container mx-auto flex items-start gap-2 px-4 py-2 text-sm sm:px-5">
        <EyeIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-text" />
        <span>
          <span className="font-semibold">{t("previewBanner.title", { level: t(`level.${level}`) })}</span>
          {" "}
          {t(`previewBanner.${level}`)}
        </span>
      </p>
    </div>
  );
}

/**
 * The preview's marker, on screen on every page however far it is scrolled:
 * which level is being previewed, and the way out. It floats above the
 * phone's bottom bar, and in the corner from `lg`. Inverted colours set it
 * apart from the trip, since it is the one thing here a viewer never sees.
 */
export function PreviewMarker({ level, tripId }: { level: ShareAccessLevel, tripId: string }) {
  const t = useText("trips.share");

  return (
    <div
      className={`
        pointer-events-none fixed inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] z-30 flex justify-center px-3
        lg:inset-x-auto lg:inset-e-5 lg:bottom-5
      `}
    >
      <div
        className={`
          pointer-events-auto flex items-center gap-1 rounded-full bg-foreground py-1 ps-3.5 pe-1 text-sm text-background shadow-lg
          shadow-black/20
        `}
        role="status"
      >
        <EyeIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="ps-1 pe-2 font-medium">{t("previewBanner.marker", { level: t(`level.${level}`) })}</span>
        <Link
          className={`
            touch-target relative inline-flex min-h-8 items-center rounded-full bg-background/15 px-3 font-medium outline-none
            hover:bg-background/25 focus-visible:ring-2 focus-visible:ring-background
          `}
          href={routes.tripPage(tripId, "plan", "settings")}
        >
          {t("previewBanner.exit")}
        </Link>
      </div>
    </div>
  );
}

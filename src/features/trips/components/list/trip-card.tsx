"use client";

import {
  CalendarCheckIcon, CopyIcon, DownloadIcon, EllipsisVerticalIcon, Share2Icon, Trash2Icon
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Link } from "@/components/ui/link";
import { useCountryNames } from "@/hooks/use-country-names";
import { useText } from "@/hooks/use-text";
import { daysBetween } from "@/utils/calendar-dates";
import { routes } from "@/utils/routes";

import { TripIcon } from "../trip-icon";

import { useTripDialogs } from "./trip-dialogs";
import { useTripDates } from "./use-trip-dates";

import type { TripListItem } from "../../types";

const STATUS_BADGE = {
  archived: "secondary",
  draft: "outline",
  planned: "brand",
} as const;

function TripMenu({ trip }: { trip: TripListItem }) {
  const t = useText("trips.list");
  const { openDelete, openDuplicate } = useTripDialogs();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={(
          <Button
            iconOnly
            aria-label={t("menu", { title: trip.title })}
            className="relative z-10 -me-2 shrink-0"
            variant="ghost"
          />
        )}
      >
        <EllipsisVerticalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-56 *:whitespace-nowrap">
        <DropdownMenuItem onClick={() => openDuplicate(trip)}>
          <CopyIcon aria-hidden="true" />
          {t("duplicate")}
        </DropdownMenuItem>
        {/* A plain link: the export route answers with a file download. */}
        <DropdownMenuItem render={<a download href={routes.tripExport(trip.id)} />}>
          <DownloadIcon aria-hidden="true" />
          {t("download")}
        </DropdownMenuItem>
        {/* Share links arrive with WP10; shown now so the menu does not reshuffle later. */}
        <DropdownMenuItem disabled>
          <Share2Icon aria-hidden="true" />
          {t("share")}
          <span className="ms-auto ps-4 text-xs text-muted-foreground">{t("soon")}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => openDelete(trip)}>
          <Trash2Icon aria-hidden="true" />
          {t("delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * One trip on the list, as a full-width row. The whole card opens the trip
 * in Plan mode; the menu and the "Today" shortcut sit above that link so
 * they stay separately tappable.
 */
export function TripCard({ trip }: { trip: TripListItem }) {
  const t = useText("trips.list");
  const formatDates = useTripDates();
  const countryName = useCountryNames();
  const { today } = trip;
  const length = trip.startDate && trip.endDate ? daysBetween(trip.startDate, trip.endDate) + 1 : null;

  return (
    <article
      className={`
        relative flex items-start gap-3 rounded-2xl border border-border/80 bg-card px-5 py-4 text-card-foreground
        transition-colors has-[a[data-card-link]:hover]:border-ring/50 motion-reduce:transition-none sm:gap-4 sm:px-6
        sm:py-5
      `}
    >
      <TripIcon className="mt-0.5 max-[380px]:hidden" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="min-w-0 text-lg leading-snug font-semibold wrap-anywhere sm:text-xl">
            <Link
              className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
              data-card-link=""
              href={routes.tripPlan(trip.id)}
            >
              {trip.title}
            </Link>
          </h3>
          <Badge variant={STATUS_BADGE[trip.status]}>{t(`status.${trip.status}`)}</Badge>
        </div>
        <p className="flex flex-wrap gap-x-2 text-base text-muted-foreground sm:text-sm">
          <span>{formatDates(trip)}</span>
          {length !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t("length", { count: length })}</span>
            </>
          )}
        </p>
        {trip.countries.length > 0 && (
          // A plain comma list: Intl list formatting differs between server and browser ICU builds.
          <p className="text-base wrap-anywhere text-foreground/80 sm:text-sm">
            {trip.countries.map(countryName).join(", ")}
          </p>
        )}
        {trip.summary && (
          <p className="line-clamp-2 max-w-prose text-base wrap-anywhere text-muted-foreground sm:text-sm">{trip.summary}</p>
        )}
        {today && (
          <Button
            className="relative z-10 mt-2 w-full justify-start sm:w-fit"
            color="brand"
            href={today.sectionId ? routes.tripTravelDay(trip.id, today.sectionId) : routes.tripTravel(trip.id)}
            size="lg"
            startContent={<CalendarCheckIcon aria-hidden="true" />}
            variant="flat"
          >
            <span className="truncate">
              {today.title
                ? t("todayWithTitle", { day: today.dayNumber, title: today.title })
                : t("today", { day: today.dayNumber })}
            </span>
          </Button>
        )}
      </div>
      <TripMenu trip={trip} />
    </article>
  );
}

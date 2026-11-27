"use client";

import {
  DownloadIcon, FolderOpenIcon, ListChecksIcon, MapIcon, PencilRulerIcon, SettingsIcon, WalletIcon
} from "lucide-react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import { DayBadge } from "../views/day-badge";
import { useDayLabel } from "../views/use-day-label";

import { useLayoutSwitch } from "./mode-switch";
import { NAV_ITEM_CLASS } from "./nav-styles";
import { useTripFrame } from "./trip-frame";
import { guidesFor } from "./trip-guides";
import { useTripPage } from "./use-trip-page";

import type { TripGuide } from "./trip-guides";
import type { TripLayout } from "./use-trip-page";
import type { TripDay, TripView } from "../../domain/trip-days";

type NavProps = {
  tripId: string,
  layout: TripLayout,
  /** Called after a link is chosen, e.g. to close the sheet it sits in. */
  onNavigate?: () => void
};

export { NAV_ITEM_CLASS } from "./nav-styles";

const CURRENT = "bg-brand-subtle font-medium text-foreground [&>svg]:text-brand";

/**
 * Closes the sheet once a plain link's click is over. Closing during the click
 * removes the link from the page before the browser follows it, and a link
 * that's no longer on the page goes nowhere (a download never starts).
 */
function closeAfterClick(close?: () => void) {
  if (close) {
    window.setTimeout(close);
  }
}

/** The trip's guide pages, without those listed in `exclude` (e.g. pages the phone bar reaches another way). */
export function TripGuidesNav({
  exclude = [], layout, onNavigate, trip, tripId,
}: NavProps & { trip: TripView, exclude?: readonly TripGuide[] }) {
  const t = useText("trips.trip.nav");
  const { href, isCurrent } = useTripPage(tripId, layout);

  return (
    <ul className="flex flex-col gap-0.5">
      {guidesFor(trip).filter((guide) => !exclude.includes(guide.key)).map(({ icon: Icon, key, page }) => (
        <li key={key}>
          <Link
            aria-current={isCurrent(page) ? "page" : undefined}
            className={cn(NAV_ITEM_CLASS, isCurrent(page) ? CURRENT : "text-foreground/80")}
            href={href(page)}
            onClick={onNavigate}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            {t(key)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Every day, with its colour, number, date and title; today is marked. */
export function TripDaysNav({ days, layout, onNavigate, tripId }: NavProps & { days: TripDay[] }) {
  const t = useText("trips.trip.day");
  const labelOf = useDayLabel();
  const { href, isCurrent } = useTripPage(tripId, layout);

  return (
    <ol className="flex flex-col gap-0.5">
      {days.map((day) => {
        const page = `days/${day.sectionId}`;
        const label = labelOf(day);

        return (
          <li key={day.sectionId}>
            <Link
              aria-current={isCurrent(page) ? "page" : undefined}
              className={cn(NAV_ITEM_CLASS, "py-1.5", isCurrent(page) ? CURRENT : "text-foreground/80")}
              href={href(page)}
              onClick={onNavigate}
            >
              <DayBadge className="size-7 text-xs" isToday={day.isToday} number={day.dayNumber} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{label.title}</span>
                {(label.when || day.isToday) && (
                  <span className="truncate text-xs text-muted-foreground">
                    {label.when}
                    {day.isToday && <span className={label.when ? "ms-1.5 font-semibold text-brand-text" : "font-semibold text-brand-text"}>{t("today")}</span>}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Trip settings, for members in both layouts (it holds Resources and Save for
 * offline): the desktop sidebar and the phone's More sheet.
 */
export function TripSettingsLink({ layout, onNavigate, tripId }: NavProps) {
  const t = useText("trips.trip.nav");
  const { href, isCurrent } = useTripPage(tripId, layout);

  return (
    <Link
      aria-current={isCurrent("settings") ? "page" : undefined}
      className={cn(NAV_ITEM_CLASS, isCurrent("settings") ? CURRENT : "text-foreground/80")}
      href={href("settings")}
      onClick={onNavigate}
    >
      <SettingsIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      {t("settings")}
    </Link>
  );
}

/** Exports the whole trip as Trip JSON, from the phone's More sheet (Settings has the same on every screen). */
export function TripDownloadLink({ onNavigate, tripId }: { tripId: string, onNavigate?: () => void }) {
  const t = useText("trips.trip.nav");

  return (
    // A plain link: the export route answers with a file download. No `download` attribute:
    // with one, the redirect to sign-in after a session ends would be saved as a file.
    <a className={cn(NAV_ITEM_CLASS, "text-foreground/80")} href={routes.tripExport(tripId)} onClick={() => closeAfterClick(onNavigate)}>
      <DownloadIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      {t("download")}
    </a>
  );
}

/**
 * The phone bar's More sheet: To-dos, Budget, Resources, Settings (Plan, for editors), the
 * other layout (members only; in Travel, the only way to Plan on a phone, since the header
 * hides its switch), Save for offline and the trip download (members; the
 * download in Plan only) and, on a framed trip, the viewer's own items (Lock).
 */
export function TripMoreNav({
  isMember, layout, onNavigate, trip, tripId,
}: NavProps & { trip: TripView, isMember: boolean }) {
  const frame = useTripFrame();
  const menuItems = frame?.menuItems;
  const t = useText("trips.trip.nav");
  const { href, isCurrent } = useTripPage(tripId, layout);
  const switchHref = useLayoutSwitch(tripId, layout);
  const other = layout === "plan" ? "travel" : "plan";
  const OtherIcon = other === "travel" ? MapIcon : PencilRulerIcon;
  const icon = "size-4 shrink-0 text-muted-foreground";

  return (
    <ul className="flex flex-col gap-0.5">
      <li>
        <Link
          aria-current={isCurrent("todos") ? "page" : undefined}
          className={cn(NAV_ITEM_CLASS, isCurrent("todos") ? CURRENT : "text-foreground/80")}
          href={href("todos")}
          onClick={onNavigate}
        >
          <ListChecksIcon aria-hidden="true" className={icon} />
          {t("todos")}
        </Link>
      </li>
      {/* Like Resources, the Budget exists in the complete trip only (`guidesFor`). */}
      {"sensitive" in trip && (
        <li>
          <Link
            aria-current={isCurrent("budget") ? "page" : undefined}
            className={cn(NAV_ITEM_CLASS, isCurrent("budget") ? CURRENT : "text-foreground/80")}
            href={href("budget")}
            onClick={onNavigate}
          >
            <WalletIcon aria-hidden="true" className={icon} />
            {t("budget")}
          </Link>
        </li>
      )}
      {/* Members find Resources (and Save for offline) in Settings. */}
      {!isMember && "resources" in trip && (
        <li>
          <Link
            aria-current={isCurrent("resources") ? "page" : undefined}
            className={cn(NAV_ITEM_CLASS, isCurrent("resources") ? CURRENT : "text-foreground/80")}
            href={href("resources")}
            onClick={onNavigate}
          >
            <FolderOpenIcon aria-hidden="true" className={icon} />
            {t("resources")}
          </Link>
        </li>
      )}
      {isMember && (
        <li>
          <TripSettingsLink layout={layout} tripId={tripId} onNavigate={onNavigate} />
        </li>
      )}
      {/* Share-link viewers (a framed trip) stay in the layout their link opens. */}
      {!frame && (
        <li>
          <Link className={cn(NAV_ITEM_CLASS, "text-foreground/80")} href={switchHref(other)} onClick={onNavigate}>
            <OtherIcon aria-hidden="true" className={icon} />
            {t(`switchTo.${other}`)}
          </Link>
        </li>
      )}
      {/* Exporting the trip file is planning work; Travel keeps its More sheet short. */}
      {isMember && layout === "plan" && (
        <li>
          <TripDownloadLink tripId={tripId} onNavigate={onNavigate} />
        </li>
      )}
      {menuItems && (
        // The frame's links (e.g. a viewer's Download) close the sheet like the rows above.
        // Only links: Lock's form posts itself and the page changes anyway.
        <li onClick={(event) => (event.target as Element).closest("a") && closeAfterClick(onNavigate)}>{menuItems}</li>
      )}
    </ul>
  );
}

"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CalendarDaysIcon, EllipsisIcon, LayoutListIcon, ListChecksIcon, NotebookTabsIcon
} from "lucide-react";
import { useMemo, useState } from "react";

import { Link } from "@/components/ui/link";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle
} from "@/components/ui/sheet";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { tripQueries } from "../../api/queries";
import { describeTripDays } from "../../domain/trip-days";

import { TripDaysNav, TripGuidesNav, TripMoreNav } from "./trip-nav";
import { useTripPage } from "./use-trip-page";

import type { TripGuide } from "./trip-guides";
import type { TripLayout } from "./use-trip-page";
import type { LucideIcon } from "lucide-react";

const TAB = `
  relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] font-medium
  text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2
  focus-visible:ring-ring motion-reduce:transition-none
`;

/** The current tab: a sky pill inside the glass, the label in full colour. */
const ACTIVE = "bg-brand-subtle text-foreground [&>svg]:text-brand";

/** Pages reached from the More sheet. */
const MORE_PAGES = ["resources", "settings", "preview"];

/** Guides the bar already reaches (their own tab, or More), so the Guides sheet leaves them out. */
const TABBED_GUIDES: readonly TripGuide[] = ["summary", "todos", "resources"];

function TabContent({ icon: Icon, label }: { icon: LucideIcon, label: string }) {
  return (
    <>
      <Icon aria-hidden="true" className="size-5" />
      {label}
    </>
  );
}

/**
 * The trip's navigation on phones, within thumb reach: Summary, Days and
 * Guides (both as sheets), To-dos and More (Resources, Settings, the other
 * layout, download). Five tabs is the limit; Travel's Today (a later slice)
 * and the Map (Milestone 3) must replace one rather than add a sixth.
 */
export function TripBottomBar({ layout, tripId }: { tripId: string, layout: TripLayout }) {
  const t = useText("trips.trip.nav");
  // Observes the trip the shell loads; never fetches on its own.
  const { data: model } = useQuery({ ...tripQueries.detail(tripId), enabled: false });
  const days = useMemo(() => (model ? describeTripDays(model.trip, model.today) : []), [model]);
  const { href, isCurrent, page } = useTripPage(tripId, layout);
  const [sheet, setSheet] = useState<"days" | "guides" | "more" | null>(null);
  const close = () => setSheet(null);

  if (!model) {
    return null;
  }

  const onDay = page.startsWith("days/");
  const onMore = MORE_PAGES.some((morePage) => page === morePage || page.startsWith(`${morePage}/`));
  // A guide page other than those with their own tab or in More.
  const onGuide = !onDay && !onMore && page !== "" && page !== "todos";

  return (
    <>
      {/* Floats above the page, clear of the home indicator; `data-mobile-action-bar` reserves room for it. */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden"
        data-mobile-action-bar=""
      >
        <nav aria-label={t("label")} className="pointer-events-auto flex w-full max-w-md gap-1 rounded-full p-1.5 glass">
          <Link aria-current={isCurrent("") ? "page" : undefined} className={cn(TAB, isCurrent("") && ACTIVE)} href={href("")}>
            <TabContent icon={LayoutListIcon} label={t("summary")} />
          </Link>
          <button aria-haspopup="dialog" className={cn(TAB, onDay && ACTIVE)} type="button" onClick={() => setSheet("days")}>
            <TabContent icon={CalendarDaysIcon} label={t("days")} />
          </button>
          <button aria-haspopup="dialog" className={cn(TAB, onGuide && ACTIVE)} type="button" onClick={() => setSheet("guides")}>
            <TabContent icon={NotebookTabsIcon} label={t("guides")} />
          </button>
          <Link
            aria-current={isCurrent("todos") ? "page" : undefined}
            className={cn(TAB, isCurrent("todos") && ACTIVE)}
            href={href("todos")}
          >
            <TabContent icon={ListChecksIcon} label={t("todos")} />
          </Link>
          <button aria-haspopup="dialog" className={cn(TAB, onMore && ACTIVE)} type="button" onClick={() => setSheet("more")}>
            <TabContent icon={EllipsisIcon} label={t("more")} />
          </button>
        </nav>
      </div>

      <Sheet open={sheet !== null} onOpenChange={(open) => !open && close()}>
        <SheetContent className="max-h-[85svh] rounded-t-3xl pb-[env(safe-area-inset-bottom)]" side="bottom">
          <SheetHeader className="px-5 pt-5 pb-2">
            <SheetTitle>{sheet === null ? "" : t(sheet)}</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-5">
            {sheet === "days" && <TripDaysNav days={days} layout={layout} tripId={tripId} onNavigate={close} />}
            {sheet === "guides" && (
              <TripGuidesNav exclude={TABBED_GUIDES} layout={layout} trip={model.trip} tripId={tripId} onNavigate={close} />
            )}
            {sheet === "more" && <TripMoreNav layout={layout} trip={model.trip} tripId={tripId} onNavigate={close} />}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

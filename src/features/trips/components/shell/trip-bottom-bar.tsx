"use client";

import {
  CalendarDaysIcon, EllipsisIcon, LayoutListIcon, ListChecksIcon, NotebookTabsIcon, SunIcon
} from "lucide-react";
import { useMemo, useState } from "react";

import { Link } from "@/components/ui/link";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle
} from "@/components/ui/sheet";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import { describeTripDays } from "../../domain/trip-days";

import { AddUndatedDayButton } from "../edit/day-actions";

import { TripProvider, canEdit } from "./trip-context";
import { useShellModel, useTripBase } from "./trip-frame";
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

/** While Today has Summary's tab, Summary is listed among the guides. */
const GUIDES_BESIDE_TODAY: readonly TripGuide[] = ["todos", "resources"];

function TabContent({ icon: Icon, label }: { icon: LucideIcon, label: string }) {
  return (
    <>
      <Icon aria-hidden="true" className="size-5" />
      {label}
    </>
  );
}

/**
 * The trip's navigation on phones and tablets (below `lg`, where the
 * sidebar is hidden), within thumb reach: Summary, Days and
 * Guides (both as sheets), To-dos and More (Resources, Settings, the other
 * layout, download). In Travel while the trip is in progress, Today takes
 * Summary's place (Summary moves into the Guides sheet). Five tabs is the
 * limit; the Map (Milestone 3) must replace one rather than add a sixth.
 */
export function TripBottomBar({ layout, tripId }: { tripId: string, layout: TripLayout }) {
  const t = useText("trips.trip.nav");
  // Reads the trip the shell loads; never fetches, nor creates the query, on its own.
  const model = useShellModel(tripId);
  const base = useTripBase(tripId);
  const days = useMemo(() => (model ? describeTripDays(model.trip, model.today) : []), [model]);
  const { href, isCurrent, page } = useTripPage(tripId, layout);
  const [sheet, setSheet] = useState<"days" | "guides" | "more" | null>(null);
  const close = () => setSheet(null);

  if (!model) {
    return null;
  }

  const todaySectionId = model.today.state === "during" ? model.today.sectionId : null;
  const showToday = layout === "travel" && model.today.state === "during";
  const onToday = Boolean(todaySectionId) && page === `days/${todaySectionId}`;
  const onDay = page.startsWith("days/") && !(showToday && onToday);
  const onMore = MORE_PAGES.some((morePage) => page === morePage || page.startsWith(`${morePage}/`));
  // A guide page other than those with their own tab or in More (Summary is a guide while Today has its tab).
  const onGuide = !page.startsWith("days/") && !onMore && page !== "todos" && (page !== "" || showToday);

  return (
    <>
      {/* Floats above the page, clear of the home indicator; `data-mobile-action-bar` reserves room for it. */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
        data-mobile-action-bar="until-lg"
      >
        <nav aria-label={t("label")} className="pointer-events-auto flex w-full max-w-md gap-1 rounded-full p-1.5 glass">
          {showToday
            ? (
              <Link aria-current={onToday ? "page" : undefined} className={cn(TAB, onToday && ACTIVE)} href={routes.pageUnder(base, "travel", "today")}>
                <TabContent icon={SunIcon} label={t("today")} />
              </Link>
            )
            : (
              <Link aria-current={isCurrent("") ? "page" : undefined} className={cn(TAB, isCurrent("") && ACTIVE)} href={href("")}>
                <TabContent icon={LayoutListIcon} label={t("summary")} />
              </Link>
            )}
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
          <div className="min-h-0 scrollbar-subtle overflow-y-auto overscroll-contain px-3 pb-5">
            {sheet === "days" && (
              <>
                {/* In Travel, say why there is no Today tab outside the trip. */}
                {layout === "travel" && (model.today.state === "before" || model.today.state === "after") && (
                  <p className="mx-2.5 mb-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
                    {model.today.state === "before"
                      ? t("todayBefore", { count: model.today.daysUntilStart })
                      : t("todayAfter")}
                  </p>
                )}
                <TripDaysNav days={days} layout={layout} tripId={tripId} onNavigate={close} />
                {/* Outside the trip shell, so the button gets the trip it adds a day to. */}
                {layout === "plan" && canEdit(model) && (
                  <TripProvider
                    value={{
                      days, layout, model, tripId,
                    }}
                  >
                    <div className="mt-1 flex flex-col">
                      <AddUndatedDayButton onDone={close} />
                    </div>
                  </TripProvider>
                )}
              </>
            )}
            {sheet === "guides" && (
              <TripGuidesNav exclude={showToday ? GUIDES_BESIDE_TODAY : TABBED_GUIDES} layout={layout} trip={model.trip} tripId={tripId} onNavigate={close} />
            )}
            {sheet === "more" && (
              <TripMoreNav
                canEdit={canEdit(model)}
                isMember={model.audience === "member"}
                layout={layout}
                trip={model.trip}
                tripId={tripId}
                onNavigate={close}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

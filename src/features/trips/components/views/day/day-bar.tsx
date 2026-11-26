"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { DayBadge } from "../day-badge";
import { useDayLabel } from "../use-day-label";

import type { TripDay } from "../../../domain/trip-days";
import type { LucideIcon } from "lucide-react";

export type DaySectionLink = { id: string, label: string, icon: LucideIcon };

/** This two-row bar and some slack; sections above its bottom count as read. */
const BAR_READING_PX = 146;

/**
 * Below the bar, wherever it sticks: under the app header (4rem), or at the
 * top where the header scrolls away (Travel on a phone).
 */
function readingLine(bar: HTMLElement | null): string {
  const stickyTop = bar ? Number.parseFloat(getComputedStyle(bar).top) : Number.NaN;

  return `-${(Number.isFinite(stickyTop) ? stickyTop : 64) + BAR_READING_PX}px 0px -50% 0px`;
}

/**
 * The section being read: the first section whose top part sits between the
 * sticky bars and the middle of the screen. Null where IntersectionObserver
 * is missing (tests, very old browsers); the links still work.
 */
function useActiveSection(ids: string[], bar: React.RefObject<HTMLElement | null>): string | null {
  const [active, setActive] = useState<string | null>(null);
  const key = ids.join(" ");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const order = key.split(" ");
    const visible = new Set<string>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          visible.add(entry.target.id);
        } else {
          visible.delete(entry.target.id);
        }
      }

      setActive(order.find((id) => visible.has(id)) ?? null);
    }, { rootMargin: readingLine(bar.current) });

    for (const id of order) {
      const element = document.getElementById(id);

      if (element) {
        observer.observe(element);
      }
    }

    return () => observer.disconnect();
  }, [key, bar]);

  return active;
}

/** Which ends of a horizontal strip have links scrolled out of view. */
function useOverflowEdges(strip: React.RefObject<HTMLElement | null>, key: string) {
  const [edges, setEdges] = useState({ end: false, start: false });

  useEffect(() => {
    const element = strip.current;

    if (!element) {
      return undefined;
    }

    const update = () => {
      const start = element.scrollLeft > 1;
      const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;

      setEdges((current) => (current.start === start && current.end === end ? current : { end, start }));
    };

    update();
    element.addEventListener("scroll", update, { passive: true });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    resize?.observe(element);

    return () => {
      element.removeEventListener("scroll", update);
      resize?.disconnect();
    };
  }, [strip, key]);

  return edges;
}

/** How wide each faded edge of the link strip is. */
const FADE_PX = 32;

/** Fades the strip's edges where more links sit out of view, so it reads as scrollable. */
function edgeMask({ end, start }: { start: boolean, end: boolean }): React.CSSProperties | undefined {
  if (!start && !end) {
    return undefined;
  }

  const mask = `linear-gradient(to right, ${start ? `transparent, black ${FADE_PX}px` : "black"}, ${end ? `black calc(100% - ${FADE_PX}px), transparent` : "black"})`;

  return { maskImage: mask, WebkitMaskImage: mask };
}

type DayBarProps = {
  day: TripDay,
  previous: TripDay | null,
  next: TripDay | null,
  sections: DaySectionLink[],
  /** Opens a section (if folded) and scrolls to it. */
  onJump: (id: string) => void
};

/**
 * Pinned under the app header (or at the top, where the header scrolls away) for the whole day: the day's disc, title and
 * date (back to the top) with the days either side, then quick links to
 * every section the day has.
 */
export function DayBar({
  day, next, onJump, previous, sections,
}: DayBarProps) {
  const t = useText("trips.trip.day");
  const labelOf = useDayLabel();
  const { layout, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const bar = useRef<HTMLDivElement>(null);
  const active = useActiveSection(sections.map((section) => section.id), bar);
  const strip = useRef<HTMLUListElement>(null);
  const edges = useOverflowEdges(strip, sections.map((section) => section.id).join(" "));

  // Keeps the marked link visible in the strip as the reader moves down the day.
  useEffect(() => {
    const list = strip.current;
    const link = list?.querySelector<HTMLElement>("[aria-current=location]");

    if (!list || !link) {
      return;
    }

    // A link under a faded edge counts as out of view, and lands clear of the fade.
    const outside = link.offsetLeft < list.scrollLeft + FADE_PX
      || link.offsetLeft + link.offsetWidth > list.scrollLeft + list.clientWidth - FADE_PX;

    if (outside) {
      list.scrollTo({ behavior: "smooth", left: Math.max(0, link.offsetLeft - FADE_PX) });
    }
  }, [active]);

  const step = (target: TripDay | null, direction: "previous" | "next") => {
    const Icon = direction === "previous" ? ChevronLeftIcon : ChevronRightIcon;

    return target
      ? (
        <Button
          iconOnly
          aria-label={`${t(direction)}: ${labelOf(target).title}`}
          color="secondary"
          href={href(`days/${target.sectionId}`)}
          title={t(direction)}
          variant="outline"
        >
          <Icon aria-hidden="true" />
        </Button>
      )
      : (
        <Button disabled iconOnly aria-label={t(direction)} color="secondary" variant="outline">
          <Icon aria-hidden="true" />
        </Button>
      );
  };

  const label = labelOf(day);

  return (
    <div
      ref={bar}
      className={`
        sticky top-(--shell-sticky-top,4rem) z-20 -mx-4 flex flex-col gap-1 border-b border-border bg-background/90 px-4 pt-2 pb-1
        backdrop-blur-md supports-backdrop-filter:bg-background/80 sm:-mx-5 sm:px-5 lg:mx-0 lg:px-0
      `}
    >
      <div className="flex items-center gap-3">
        <a
          aria-label={t("backToTop", { title: label.title })}
          className="-mx-1 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          href="#day-intro"
          onClick={(event) => {
            event.preventDefault();
            window.scrollTo({ behavior: "smooth", top: 0 });
          }}
        >
          <DayBadge className="size-8" isToday={day.isToday} number={day.dayNumber} />
          <span aria-hidden="true" className="flex min-w-0 flex-col leading-tight">
            <span className="truncate font-semibold">{label.title}</span>
            {(label.when || day.isToday) && (
              <span className="truncate text-xs text-muted-foreground">
                {label.when}
                {day.isToday && <span className={cn("font-semibold text-brand-text", label.when && "ms-1.5")}>{t("today")}</span>}
              </span>
            )}
          </span>
        </a>
        <div className="flex shrink-0 gap-1.5">
          {step(previous, "previous")}
          {step(next, "next")}
        </div>
      </div>
      <nav aria-label={t("sectionsLabel")} className="-mx-1 min-w-0">
        <ul ref={strip} className="relative no-scrollbar flex gap-1 overflow-x-auto overscroll-x-contain p-1" style={edgeMask(edges)}>
          {sections.map((section) => (
            <li key={section.id} className="shrink-0">
              <a
                aria-current={active === section.id ? "location" : undefined}
                className={cn(
                  `
                    touch-target relative inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm whitespace-nowrap transition-colors outline-none
                    hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none
                  `,
                  active === section.id ? "bg-brand-subtle font-medium text-foreground" : "text-muted-foreground",
                )}
                href={`#${section.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  onJump(section.id);
                }}
              >
                <section.icon aria-hidden="true" className="size-3.5 shrink-0 opacity-80" />
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

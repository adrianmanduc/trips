"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronDownIcon, ExternalLinkIcon, PencilIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import { cn } from "@/utils/styles";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type DaySectionProps = {
  id: string,
  title: string,
  /** The heading's icon; or pass `leading` for something else (e.g. a day disc). */
  icon?: LucideIcon,
  leading?: ReactNode,
  children: ReactNode,
  /** Shown beside the title, e.g. a count or a status. */
  aside?: ReactNode,
  /**
   * Puts a longer aside (a hotel's dates, nights and area) on its own row under
   * the title at every width, taking up to two lines instead of being cut.
   */
  stackAside?: boolean,
  open: boolean,
  onOpenChange: (open: boolean) => void,
  /** Overrides the anchor offset (`scroll-mt-*`); day pages leave room for the sticky day bar. */
  className?: string,
  /** Plan editors: opens this section's edit sheet (a button beside the heading, outside the fold control). */
  onEdit?: () => void,
  editLabel?: string
};

/**
 * One part of a day page: a card whose heading row folds it away. Open state
 * is held by the day view, so its quick links can open a section before
 * scrolling to it. The id is the anchor (e.g. `#todos`); `scroll-mt` keeps
 * the heading clear of the app header and the sticky day bar.
 */
export function DaySection({
  aside, children, className, editLabel, icon: Icon, id, leading, onEdit, onOpenChange, open, stackAside = false, title,
}: DaySectionProps) {
  const headingId = `${id}-title`;

  return (
    <Collapsible.Root
      open={open}
      render={(
        <section
          aria-labelledby={headingId}
          // Clear of the day bar. The page's scroll padding already leaves room for the header where it
          // sticks (5rem, or 1rem where it scrolls away), so this adds only the bar's height: the section
          // lands 9rem below the header, just past the bar's reading line, so its link is the one marked.
          className={cn("scroll-mt-32 rounded-2xl border border-border bg-card shadow-xs", className)}
          id={id}
        />
      )}
      onOpenChange={onOpenChange}
    >
      <div className="relative flex min-w-0 items-center">
        <h2 className="flex min-w-0 flex-1">
          <Collapsible.Trigger
            className={`
            group flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl px-4 text-start outline-none
            focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5
          `}
          >
            {leading ?? (Icon && <Icon aria-hidden="true" className="size-4.5 shrink-0 text-brand-text" />)}
            {/* Long titles (drives, days) wrap to a second line before they're cut; on phones (or with `stackAside`) the aside sits under the title. */}
            <span className={cn("flex min-w-0 flex-col py-2", !stackAside && "sm:flex-row sm:items-center sm:gap-3")}>
              <span className="line-clamp-2 min-w-0 text-base leading-snug font-semibold tracking-tight wrap-anywhere" id={headingId}>{title}</span>
              {aside && (
                <span className={cn("min-w-0 shrink-3 text-sm font-normal text-muted-foreground", stackAside ? "line-clamp-2" : "truncate")}>
                  {aside}
                </span>
              )}
            </span>
            {/* Room for the edit button, which sits over this gap, before the fold arrow. */}
            {onEdit && <span aria-hidden="true" className="ms-auto w-9 shrink-0" />}
            {/* Hover lights up only the fold control, not the whole heading row. */}
            <span
              aria-hidden="true"
              className={cn(
                `
                  inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors
                  group-hover:bg-muted group-hover:text-foreground motion-reduce:transition-none
                `,
                !onEdit && "ms-auto",
              )}
            >
              <ChevronDownIcon className="size-4 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none" />
            </span>
          </Collapsible.Trigger>
        </h2>
        {/* Edit, then the fold arrow: a separate button over the heading's gap, so it never folds the section. */}
        {onEdit && (
          <Button
            iconOnly
            aria-label={editLabel ?? title}
            className="absolute inset-e-15 top-1/2 -translate-y-1/2 sm:inset-e-16"
            color="secondary"
            variant="ghost"
            onClick={onEdit}
          >
            <PencilIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <Collapsible.Panel className="px-4 pb-5 sm:px-5">{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** A link that leaves the app, in a new tab. */
export function ExternalLink({ children, className, href }: { href: string, children: ReactNode, className?: string }) {
  return (
    <a
      className={cn(
        `
          inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-brand-text underline-offset-4
          outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0
        `,
        className,
      )}
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      {children}
      <ExternalLinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
    </a>
  );
}

/** A small rounded label; colours come from the caller's semantic tokens. */
export function Chip({ children, className }: { children: ReactNode, className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", className)}>
      {children}
    </span>
  );
}

/** A soft inset panel inside a section (a booking note, Plan B, a walk). */
export function InsetPanel({ children, className }: { children: ReactNode, className?: string }) {
  return <div className={cn("rounded-xl border border-border bg-background/60 px-4 py-3", className)}>{children}</div>;
}

/** Label-over-value facts (check-in, distance, …) in a wrapping row. */
export function Facts({ items }: { items: { label: string, value: ReactNode }[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {items.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="font-medium wrap-anywhere tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

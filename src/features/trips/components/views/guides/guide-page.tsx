"use client";

import { PencilIcon, PlusIcon } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type GuidePageProps = {
  title: string,
  description: string,
  icon: LucideIcon,
  /** Plan editors: buttons that add to the guide (e.g. "Add hotel"). */
  actions?: ReactNode,
  children: ReactNode
};

/** A guide's add button, shown to Plan editors under the guide's title. */
export function GuideAddButton({ children, onClick }: { children: ReactNode, onClick: () => void }) {
  return (
    <Button color="secondary" size="sm" variant="outline" onClick={onClick}>
      <PlusIcon aria-hidden="true" />
      {children}
    </Button>
  );
}

/** A record's edit button on a guide card (Plan editors). */
export function GuideEditButton({ className, label, onClick }: { label: string, onClick: () => void, className?: string }) {
  return (
    <Button
      iconOnly
      aria-label={label}
      className={className}
      color="secondary"
      variant="ghost"
      onClick={onClick}
    >
      <PencilIcon aria-hidden="true" />
    </Button>
  );
}

/**
 * Scrolls to `#<id>` once the guide has rendered: the trip loads on the
 * client, so the browser's own jump happens before the target exists (e.g.
 * a day's "Hotel" link to `…/accommodations#hotel-<id>`).
 */
export function useScrollToHash(onTarget?: (id: string) => void) {
  useEffect(() => {
    let frame = 0;
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));

      if (!id) {
        return;
      }

      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        onTarget?.(id);
        requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
      });
    };

    go();
    // And when the page itself names another target (a pin on the page's map does).
    window.addEventListener("hashchange", go);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", go);
    };
    // The handler reads the address when called; subscribing once is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** The frame of a trip guide: its title and a one-line description, then the guide's content. */
export function GuidePage({
  actions, children, description, icon: Icon, title,
}: GuidePageProps) {
  return (
    <article className="flex flex-col gap-4">
      <header className="mb-2 flex items-start gap-3">
        <span aria-hidden="true" className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand-text">
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
          <p className="max-w-prose text-muted-foreground">{description}</p>
        </div>
      </header>
      {actions && <div className="-mt-2 flex flex-wrap justify-end gap-2">{actions}</div>}
      {children}
    </article>
  );
}

/** What a guide shows when the trip has nothing for it yet. */
export function GuideEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-border px-5 py-8 text-center text-muted-foreground">{children}</p>;
}

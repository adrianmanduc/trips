"use client";

import { useEffect } from "react";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type GuidePageProps = {
  title: string,
  description: string,
  icon: LucideIcon,
  children: ReactNode
};

/**
 * Scrolls to `#<id>` once the guide has rendered: the trip loads on the
 * client, so the browser's own jump happens before the target exists (e.g.
 * a day's "Hotel" link to `…/accommodations#hotel-<id>`).
 */
export function useScrollToHash(onTarget?: (id: string) => void) {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));

    if (!id) {
      return undefined;
    }

    const frame = requestAnimationFrame(() => {
      onTarget?.(id);
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    });

    return () => cancelAnimationFrame(frame);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** The frame of a trip guide: its title and a one-line description, then the guide's content. */
export function GuidePage({
  children, description, icon: Icon, title,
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
      {children}
    </article>
  );
}

/** What a guide shows when the trip has nothing for it yet. */
export function GuideEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-border px-5 py-8 text-center text-muted-foreground">{children}</p>;
}

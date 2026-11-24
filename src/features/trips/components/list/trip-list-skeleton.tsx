"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useText } from "@/hooks/use-text";

/** Placeholder with the list's shape (heading, group label, cards), so nothing shifts when trips arrive. */
export function TripListSkeleton({ cards = 3 }: { cards?: number }) {
  const t = useText("trips.list");

  return (
    <div aria-busy="true" role="status">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="h-8 w-28 sm:h-9" />
      <Skeleton className="mt-6 mb-3 h-5 w-24" />
      <ul className="flex flex-col gap-3">
        {Array.from({ length: cards }, (_, index) => (
          <li key={index} className="flex items-start gap-3 rounded-2xl border border-border bg-card px-5 py-4 shadow-xs sm:gap-4 sm:px-6 sm:py-5">
            <Skeleton className="mt-0.5 size-11 shrink-0 rounded-xl max-[380px]:hidden" />
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-6 w-1/2 max-w-64" />
                <Skeleton className="h-5 w-14" />
              </div>
              <Skeleton className="h-4 w-48" />
            </div>
            <Skeleton className="size-9 shrink-0 rounded-md" />
          </li>
        ))}
      </ul>
    </div>
  );
}

"use client";

import { CloudAlertIcon, MapPinOffIcon, RotateCwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import type { ReactNode } from "react";

function StatePanel({ children, description, icon, title }: { icon: ReactNode, title: string, description: string, children: ReactNode }) {
  return (
    <div className="mx-auto mt-8 max-w-lg rounded-3xl border border-border/70 bg-card px-6 py-14 text-center" role="alert">
      <span aria-hidden="true" className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        {icon}
      </span>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight text-balance">{title}</h1>
      <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-balance text-muted-foreground">{description}</p>
      <div className="mt-8 flex justify-center">{children}</div>
    </div>
  );
}

/** The trip does not exist here (deleted, another workspace, or a wrong link). */
export function TripNotFound() {
  const t = useText("trips.trip.notFound");

  return (
    <StatePanel description={t("description")} icon={<MapPinOffIcon className="size-6" strokeWidth={1.75} />} title={t("title")}>
      <Button href={routes.home} size="lg">{t("back")}</Button>
    </StatePanel>
  );
}

export function TripLoadFailed({ isRetrying, onRetry }: { onRetry: () => void, isRetrying: boolean }) {
  const t = useText("trips.trip.loadFailed");
  const tList = useText("trips.list");

  return (
    <StatePanel description={t("description")} icon={<CloudAlertIcon className="size-6" strokeWidth={1.75} />} title={t("title")}>
      <Button loading={isRetrying} size="lg" startContent={<RotateCwIcon aria-hidden="true" />} onClick={onRetry}>
        {tList("retry")}
      </Button>
    </StatePanel>
  );
}

/** The shell's shape while the trip loads: sidebar on desktop, heading and rows in the content column. */
export function TripShellSkeleton() {
  const t = useText("trips.trip");

  return (
    <div aria-busy="true" className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10" role="status">
      <span className="sr-only">{t("loading")}</span>
      <div className="hidden flex-col gap-2 lg:flex">
        {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-9 w-full" />)}
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-2/3 max-w-80" />
        <Skeleton className="h-4 w-48" />
        {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="mt-3 h-16 w-full rounded-2xl" />)}
      </div>
    </div>
  );
}

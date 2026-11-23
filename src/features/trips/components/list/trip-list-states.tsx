"use client";

import { CloudAlertIcon, RotateCwIcon, WifiOffIcon } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { TripListActions } from "./trip-dialogs";

import type { ReactNode } from "react";

const DOT_FIELD_MASK = "radial-gradient(ellipse 60% 70% at 50% 40%, black 15%, transparent 75%)";

type StatePanelProps = {
  /** Mark or icon above the heading. */
  visual: ReactNode,
  title: string,
  description: string,
  children?: ReactNode,
  /** `alert` for problems, so screen readers announce them when they appear. */
  role?: "alert" | "status",
  /** Tints the dot field: the brand for invitations, neutral for problems. */
  tone?: "brand" | "neutral"
};

/** The list's full-panel states (empty, failed, offline): one shape, so they read as the same place. */
function StatePanel({
  children, description, role, title, tone = "brand", visual,
}: StatePanelProps) {
  return (
    <div className="relative isolate mt-8 overflow-hidden rounded-3xl border border-border/70 bg-card px-6 py-14 text-center sm:py-20" role={role}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        {tone === "brand" && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_35%,var(--brand-subtle)_0%,transparent_70%)]" />
        )}
        <div
          className={cn("absolute inset-0", tone === "brand" ? "opacity-10" : "opacity-7")}
          style={{
            backgroundImage: "radial-gradient(circle, var(--foreground) 1.1px, transparent 1.6px)",
            backgroundPosition: "center",
            backgroundSize: "20px 20px",
            maskImage: DOT_FIELD_MASK,
            WebkitMaskImage: DOT_FIELD_MASK,
          }}
        />
      </div>
      {visual}
      <h2 className="mt-8 text-2xl font-semibold tracking-tight text-balance">{title}</h2>
      <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-balance text-muted-foreground">{description}</p>
      {children}
    </div>
  );
}

/** No trips yet: the brand mark and both ways to start. */
export function EmptyState() {
  const t = useText("trips.list");

  return (
    <StatePanel
      description={t("emptyDescription")}
      title={t("emptyTitle")}
      visual={<Logo className="mx-auto" size="lg" variant="icon" />}
    >
      <TripListActions className="mx-auto mt-8 flex max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center" />
    </StatePanel>
  );
}

function ProblemIcon({ icon: Icon }: { icon: typeof CloudAlertIcon }) {
  return (
    <span aria-hidden="true" className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
      <Icon className="size-6" strokeWidth={1.75} />
    </span>
  );
}

const subscribeToConnection = (onChange: () => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);

  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

/** Whether the browser reports a connection; true while rendering on the server. */
export function useIsOnline() {
  return useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);
}

/** No connection: nothing to do but wait; the list loads by itself once it is back. */
export function OfflineState() {
  const t = useText("trips.list");

  return (
    <StatePanel
      description={t("offlineDescription")}
      role="status"
      title={t("offlineTitle")}
      tone="neutral"
      visual={<ProblemIcon icon={WifiOffIcon} />}
    />
  );
}

type LoadErrorStateProps = {
  onRetry: () => void,
  isRetrying: boolean
};

/** The list could not be loaded: say so plainly, reassure, and offer the one useful action. */
export function LoadErrorState({ isRetrying, onRetry }: LoadErrorStateProps) {
  const t = useText("trips.list");

  return (
    <StatePanel
      description={t("loadFailedDescription")}
      role="alert"
      title={t("loadFailedTitle")}
      tone="neutral"
      visual={<ProblemIcon icon={CloudAlertIcon} />}
    >
      <Button
        className="mt-8"
        loading={isRetrying}
        size="lg"
        startContent={<RotateCwIcon aria-hidden="true" />}
        onClick={onRetry}
      >
        {t("retry")}
      </Button>
    </StatePanel>
  );
}

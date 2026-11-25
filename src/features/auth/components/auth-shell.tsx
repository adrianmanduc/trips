import { OFFLINE_CLEAR, OfflineMarker } from "@/components/common/offline-marker";
import { ThemeMenu } from "@/components/common/theme-menu";
import { SiteFooter } from "@/components/layout/site-footer";

import type { ReactNode } from "react";

type AuthShellProps = {
  children: ReactNode
};

export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center bg-muted/30 px-4 pt-8 sm:px-6 md:bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 hidden md:block"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,var(--brand-subtle)_0%,transparent_58%)]" />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: "linear-gradient(var(--brand) 1px, transparent 1px), linear-gradient(90deg, var(--brand) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "radial-gradient(ellipse at center, black, transparent 72%)",
            opacity: 0.10,
            WebkitMaskImage: "radial-gradient(ellipse at center, black, transparent 72%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: "radial-gradient(circle, var(--brand) 1px, transparent 1.4px)",
            backgroundSize: "24px 24px",
            maskImage: "radial-gradient(ellipse at center, black, transparent 72%)",
            opacity: 0.08,
            WebkitMaskImage: "radial-gradient(ellipse at center, black, transparent 72%)",
          }}
        />
      </div>
      {/* Sign-in and no-access screens: nobody may read a trip here, so offline copies go. */}
      <OfflineMarker value={OFFLINE_CLEAR} />
      <ThemeMenu className="absolute top-4 right-4 z-20" />
      <div className="relative z-10 flex w-full flex-1 items-center justify-center">
        {children}
      </div>
      <SiteFooter className="relative z-10" variant="credit" />
    </div>
  );
}

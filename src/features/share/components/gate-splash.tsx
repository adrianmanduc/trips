"use client";

import { useEffect, useState } from "react";

import { RouteReveal } from "@/components/ui/route-reveal";

/** The drawing at a bit over half the home page's pace; `splash-out` (components.css) lifts it right after. */
const SPLASH_PACE = 0.55;

/**
 * What someone opening a share link sees first: the TRIPS logo drawing itself
 * on the brand backdrop, as on the home page, then lifting off the password
 * gate underneath. Pure CSS, so it plays before any script loads and lifts on
 * its own; a tap or any key lifts it at once (the key still reaches the
 * password field, which has focus). Hidden from assistive tech, which reads
 * the gate straight away, and not shown at all with reduced motion.
 */
export function GateSplash() {
  const [lifted, setLifted] = useState(false);

  useEffect(() => {
    const lift = () => setLifted(true);

    window.addEventListener("keydown", lift, { once: true });

    return () => window.removeEventListener("keydown", lift);
  }, []);

  if (lifted) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      // Hidden unless motion is allowed: a browser that can't run the fade-out never gets the cover.
      className="fixed inset-0 z-50 hidden items-center justify-center bg-background px-8 motion-safe:flex motion-safe:animate-splash-out"
      role="presentation"
      onPointerDown={() => setLifted(true)}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_50%,var(--brand-subtle)_0%,transparent_70%)]" />
      <RouteReveal className="relative max-w-80 sm:max-w-lg" pace={SPLASH_PACE} />
    </div>
  );
}

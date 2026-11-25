"use client";

import { useCallback, useSyncExternalStore } from "react";

const noTime = () => null;

/**
 * The browser's clock, rounded down to `intervalMs` and moving on at each
 * step (and when the tab comes back into view, since phones pause timers).
 * Null on the server and while hydrating, so the first render matches the
 * server's HTML; callers fall back to the server's value until then.
 */
export function useClientNow(intervalMs: number): Date | null {
  const subscribe = useCallback((onChange: () => void) => {
    let timer: ReturnType<typeof setTimeout>;

    const schedule = () => {
      // Wake at the next step's boundary rather than drifting.
      timer = setTimeout(() => {
        onChange();
        schedule();
      }, intervalMs - (Date.now() % intervalMs));
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        onChange();
      }
    };

    schedule();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);

  // A number, so the snapshot stays equal within a step.
  const step = useSyncExternalStore(subscribe, () => Math.floor(Date.now() / intervalMs) * intervalMs, noTime);

  return step === null ? null : new Date(step);
}

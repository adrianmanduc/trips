"use client";

import { useSyncExternalStore } from "react";

const KEY = "trips.highlightMustSees";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * The "Highlight must-sees" preference: a per-browser convenience, so it
 * lives in localStorage (off when storage is unavailable). Off on the server
 * and during hydration, then the stored value; every day page shares it.
 */
export function useMustSeeHighlight(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, read, () => false);

  const set = (next: boolean) => {
    try {
      window.localStorage.setItem(KEY, next ? "1" : "0");
    } catch {
      // Storage blocked (private mode, site data off): the preference can't be kept, so it stays off.
    }

    listeners.forEach((listener) => listener());
  };

  return [on, set];
}

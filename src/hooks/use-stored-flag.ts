"use client";

import { useCallback, useSyncExternalStore } from "react";

import { LocalStorage } from "@/lib/storage";

const CHANGE_EVENT = "trips:stored-flag";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);

  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/**
 * A yes/no preference remembered on this device (e.g. "Hide done"). The
 * server and the first render see `false`; the stored value follows once the
 * page is running, so there's no hydration mismatch. Other tabs follow too.
 */
export function useStoredFlag(key: string): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(subscribe, () => LocalStorage.get(key) === true, () => false);
  const setValue = useCallback((next: boolean) => {
    if (next) {
      LocalStorage.set(key, true);
    } else {
      LocalStorage.remove(key);
    }

    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [key]);

  return [value, setValue];
}

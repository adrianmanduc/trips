"use client";

import { useSyncExternalStore } from "react";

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

"use client";

import { useCallback, useEffect, useState } from "react";

/** Fired on the window when this hook changes the address, so every reader of it re-reads. */
const CHANGED = "trips:search-param";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGED, onChange);

  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

/**
 * One search parameter of the page's address as state: what a page shows
 * (a chosen day, a chosen place) then survives a reload, can be linked to,
 * and is what the Back button returns to. Setting it replaces the current
 * history entry, so choosing things does not pile up Back steps; null
 * removes the parameter. It is null while the page is rendered on the server.
 */
export function useSearchParam(name: string): [string | null, (value: string | null) => void] {
  // Read after the page is on screen, not while it is hydrated: the server knows no address, and a value that
  // only differs on the client must still reach the page on a full load.
  const [value, setValue] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setValue(new URLSearchParams(window.location.search).get(name));

    read();

    return subscribe(read);
  }, [name]);

  const set = useCallback((next: string | null) => {
    const url = new URL(window.location.href);

    if (next === null) {
      url.searchParams.delete(name);
    } else {
      url.searchParams.set(name, next);
    }

    if (url.href !== window.location.href) {
      window.history.replaceState(window.history.state, "", url);
      window.dispatchEvent(new Event(CHANGED));
    }
  }, [name]);

  return [value, set];
}

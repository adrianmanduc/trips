"use client";

import { useRef, useState } from "react";

const PREFIX = "trips.draft.";

function readDraft<T>(key: string): T | null {
  try {
    const stored = window.sessionStorage.getItem(PREFIX + key);

    return stored ? (JSON.parse(stored) as T) : null;
  } catch {
    return null;
  }
}

function writeDraft(key: string, value: unknown | null) {
  try {
    if (value === null) {
      window.sessionStorage.removeItem(PREFIX + key);
    } else {
      window.sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
    }
  } catch {
    // Storage blocked: the draft lives only as long as the sheet stays open.
  }
}

/**
 * An edit sheet's form values, kept as a draft in this tab's session storage
 * under the record's key, so input survives the phone locking, the browser
 * going to the background or a reload. Opening the same record's sheet again
 * restores it; `clear` (after Save or Cancel) forgets it. `restored` tells the
 * sheet to mention the draft.
 */
export function useEditDraft<T>(key: string, initial: T) {
  const [state, setState] = useState(() => {
    const draft = readDraft<T>(key);

    return { restored: draft !== null, value: draft ?? initial };
  });
  // The latest value, so several updates in one event build on each other.
  const latest = useRef(state.value);

  const set = (next: T | ((current: T) => T)) => {
    const value = typeof next === "function" ? (next as (current: T) => T)(latest.current) : next;
    latest.current = value;
    writeDraft(key, value);
    setState((current) => ({ ...current, value }));
  };

  const clear = () => writeDraft(key, null);

  const discard = () => {
    clear();
    latest.current = initial;
    setState({ restored: false, value: initial });
  };

  return {
    clear, discard, restored: state.restored, set, value: state.value,
  };
}

"use client";

import { useIsMutating } from "@tanstack/react-query";
import { useState } from "react";

import type { MutationKey } from "@tanstack/react-query";

/**
 * While `mutationKey` is running, the dialog ignores Escape, the backdrop
 * and its close button, so a request never finishes behind a closed dialog
 * (losing its navigation, toast or error).
 */
export function useBusyDialog(mutationKey: MutationKey) {
  const isBusy = useIsMutating({ mutationKey }) > 0;

  return { isBusy, onOpenChange: (handler: (open: boolean) => void) => (open: boolean) => (open || !isBusy) && handler(open) };
}

/**
 * Keeps the last item shown while a dialog animates closed, so the sheet does
 * not slide away empty. Clear it in `onOpenChangeComplete`.
 */
export function useLingeringItem<T>(item: T | null) {
  const [shown, setShown] = useState(item);

  // Adopt a newly opened item during render (React's derived-state pattern).
  if (item !== null && item !== shown) {
    setShown(item);
  }

  return { clear: () => setShown(null), shown: item ?? shown };
}

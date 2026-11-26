"use client";

import { toastManager } from "@/components/ui/toast";
import { useText } from "@/hooks/use-text";

/**
 * Copies text and says so in a toast titled `title`; a refused clipboard says
 * `failedTitle`, or by default how to copy by hand.
 */
export function useCopy() {
  const t = useText("common.copy");

  return async (text: string, title: string, failedTitle?: string) => {
    try {
      await globalThis.navigator.clipboard.writeText(text);
      toastManager.add({ title, type: "success" });
    } catch {
      toastManager.add({ title: failedTitle ?? t("failed"), type: "error" });
    }
  };
}

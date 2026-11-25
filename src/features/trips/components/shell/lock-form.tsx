"use client";

import { LockIcon } from "lucide-react";

import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

/**
 * Lock: a share-link viewer forgets the password in this browser (a plain
 * form post, so it works without JavaScript) and is back at the gate.
 */
export function LockForm({ className, iconOnly = false, linkId }: { linkId: string, className?: string, iconOnly?: boolean }) {
  const t = useText("trips.viewer");

  return (
    <form action={routes.shareLock(linkId)} method="post">
      <button
        aria-label={iconOnly ? t("lock") : undefined}
        className={cn("inline-flex cursor-pointer items-center gap-2", className)}
        title={t("lockHint")}
        type="submit"
      >
        <LockIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        {!iconOnly && t("lock")}
      </button>
    </form>
  );
}

"use client";

import { LoaderCircle } from "lucide-react";

import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

/** An indeterminate loading indicator, announced to screen readers. Stops spinning with reduced motion. */
export function Spinner({ className }: { className?: string }) {
  const t = useText("common");

  return (
    <span className={cn("inline-flex text-muted-foreground", className)} role="status">
      <LoaderCircle aria-hidden="true" className="size-8 motion-safe:animate-spin" />
      <span className="sr-only">{t("loading")}</span>
    </span>
  );
}

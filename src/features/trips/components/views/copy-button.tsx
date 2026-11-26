"use client";

import { CopyIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useCopy } from "@/hooks/use-copy";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

/** An icon button that copies `value`, named after what it copies ("Copy Booking reference"). */
export function CopyButton({ className, label, value }: { value: string, label: string, className?: string }) {
  const t = useText("trips.trip.private");
  const copy = useCopy();

  return (
    <Button
      iconOnly
      aria-label={t("copy", { label })}
      className={cn("-my-2 shrink-0", className)}
      color="secondary"
      size="sm"
      title={t("copy", { label })}
      variant="ghost"
      onClick={() => void copy(value, t("copied", { label }))}
    >
      <CopyIcon aria-hidden="true" />
    </Button>
  );
}

"use client";

import { DownloadIcon } from "lucide-react";

import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

/**
 * Download: the shared trip as a file, as this viewer sees it. A plain link:
 * the download route answers with the file, so the page stays. No `download`
 * attribute: with one, the redirect to the gate after a session ends would be
 * saved as a file instead of shown.
 */
export function ViewerDownloadLink({ className, iconOnly = false, linkId }: { linkId: string, className?: string, iconOnly?: boolean }) {
  const t = useText("trips.viewer");

  return (
    <a
      aria-label={iconOnly ? t("download") : undefined}
      className={cn("inline-flex items-center gap-2", className)}
      href={routes.shareDownload(linkId)}
      title={t("downloadHint")}
    >
      <DownloadIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      {!iconOnly && t("download")}
    </a>
  );
}

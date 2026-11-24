"use client";

import {
  ExternalLinkIcon, FolderOpenIcon, HardDriveIcon, LinkIcon
} from "lucide-react";

import { useText } from "@/hooks/use-text";

import { useTripContext } from "../../shell/trip-context";

import { GuideEmpty, GuidePage } from "./guide-page";

import type { TripResource } from "../../../schema/trip-document";

const KIND_ICON = { google_drive: HardDriveIcon, link: LinkIcon } as const;

/**
 * The trip's documents and links (tickets, booking folders, maps), opening in
 * a new tab. Resources exist only in the complete trip; for a shareable view
 * the page says there is nothing here, and its navigation entry is absent.
 */
export function ResourcesView() {
  const t = useText("trips.trip.guides.resources");
  const { model } = useTripContext();
  const resources: TripResource[] = "resources" in model.trip ? model.trip.resources : [];

  return (
    <GuidePage description={t("description")} icon={FolderOpenIcon} title={t("title")}>
      {resources.length === 0
        ? <GuideEmpty>{t("empty")}</GuideEmpty>
        : (
          <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            {resources.map((resource) => {
              const Icon = KIND_ICON[resource.kind];

              return (
                <li key={resource.id}>
                  <a
                    className="flex items-start gap-3 px-4 py-3.5 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
                    href={resource.url}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <Icon aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-brand-text" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-medium wrap-anywhere">{resource.title}</span>
                      {resource.description && <span className="text-sm wrap-anywhere text-muted-foreground">{resource.description}</span>}
                    </span>
                    <ExternalLinkIcon aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-muted-foreground" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
    </GuidePage>
  );
}

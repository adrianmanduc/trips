"use client";

import {
  ExternalLinkIcon, FolderOpenIcon, HardDriveIcon, LinkIcon
} from "lucide-react";
import { useState } from "react";

import { SettingsCard } from "@/components/common/settings-card";
import { useText } from "@/hooks/use-text";

import { ResourceSheet } from "../../edit/planning-sheets";
import { useCanEdit, useTripContext } from "../../shell/trip-context";

import {
  GuideAddButton, GuideEditButton, GuideEmpty, GuidePage
} from "./guide-page";

import type { TripResource } from "../../../schema/trip-document";

const KIND_ICON = { google_drive: HardDriveIcon, link: LinkIcon } as const;

/**
 * The trip's documents and links (tickets, booking folders, maps), opening in
 * a new tab, with an editor's add and edit buttons. Resources exist only in
 * the complete trip; a shareable view has none.
 */
function useResources() {
  const { model } = useTripContext();
  const canEdit = useCanEdit();
  const [editing, setEditing] = useState<{ resourceId: string | null } | null>(null);
  const resources: TripResource[] = "resources" in model.trip ? model.trip.resources : [];

  return {
    canEdit, editing, resources, setEditing,
  };
}

/**
 * Members find Resources on the trip's Settings, in both layouts; this card is
 * that section.
 */
export function ResourcesCard() {
  const t = useText("trips.trip.guides.resources");
  const tEdit = useText("trips.edit.resource");
  const state = useResources();

  return (
    <SettingsCard
      action={state.canEdit && <GuideAddButton onClick={() => state.setEditing({ resourceId: null })}>{tEdit("add")}</GuideAddButton>}
      title={t("title")}
    >
      <p className="max-w-prose text-sm text-muted-foreground">{t("description")}</p>
      <ResourcesList {...state} />
    </SettingsCard>
  );
}

/**
 * The Resources guide page, for Full-trip share-link viewers (members have
 * the Settings card instead). For a shareable view the page says there is
 * nothing here, and its navigation entry is absent.
 */
export function ResourcesView() {
  const t = useText("trips.trip.guides.resources");
  const tEdit = useText("trips.edit.resource");
  const state = useResources();

  return (
    <GuidePage
      actions={state.canEdit && <GuideAddButton onClick={() => state.setEditing({ resourceId: null })}>{tEdit("add")}</GuideAddButton>}
      description={t("description")}
      icon={FolderOpenIcon}
      title={t("title")}
    >
      <ResourcesList {...state} />
    </GuidePage>
  );
}

function ResourcesList({
  canEdit, editing, resources, setEditing,
}: ReturnType<typeof useResources>) {
  const t = useText("trips.trip.guides.resources");
  const tEdit = useText("trips.edit.resource");

  return (
    <>
      {editing && <ResourceSheet resourceId={editing.resourceId} onClose={() => setEditing(null)} />}
      {resources.length === 0
        ? <GuideEmpty>{t("empty")}</GuideEmpty>
        : (
          <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            {resources.map((resource) => {
              const Icon = KIND_ICON[resource.kind];

              return (
                <li key={resource.id} className="flex items-center">
                  <a
                    className={`
                      flex min-w-0 flex-1 items-start gap-3 px-4 py-3.5 outline-none hover:bg-muted/50 focus-visible:ring-2
                      focus-visible:ring-ring focus-visible:ring-inset sm:px-5
                    `}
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
                  {canEdit && (
                    <GuideEditButton
                      className="me-2 shrink-0"
                      label={tEdit("edit", { name: resource.title })}
                      onClick={() => setEditing({ resourceId: resource.id })}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </>
  );
}

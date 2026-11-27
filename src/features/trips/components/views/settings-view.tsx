"use client";

import {
  CalendarRangeIcon, DownloadIcon, FileUpIcon, PencilIcon, SettingsIcon, Trash2Icon
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { SettingsCard } from "@/components/common/settings-card";
import { Button, buttonClassName } from "@/components/ui/button";
import { useCountryNames } from "@/hooks/use-country-names";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { ChangeDatesDialog } from "../edit/change-dates-dialog";

import { SnapshotsCard } from "../edit/snapshots-card";
import { TripDetailsSheet } from "../edit/trip-details-sheet";
import { DeleteTripDialog } from "../list/delete-trip-dialog";
import { ImportTripDialog } from "../list/import-trip-dialog";
import { useTripDates } from "../list/use-trip-dates";
import { SaveOfflineCard } from "../offline/trip-offline";
import { useCanEdit, useTripContext } from "../shell/trip-context";

import { Facts } from "./day/day-parts";
import { GuideEmpty, GuidePage } from "./guides/guide-page";
import { ResourcesCard } from "./guides/resources-view";

import type { ReactNode } from "react";

/**
 * Trip settings, for members in both layouts. Everyone gets the trip's
 * Resources (documents and links) and Save for offline. In Plan, viewers who
 * may edit also get the trip's details (name, summary, countries, time zone,
 * rental car); its dates, changed through a preview of what happens to each
 * day; Export and import (the trip as a file, or replacing everything in it
 * with a file); snapshots to go back to; share links; and deleting the trip.
 */
export function SettingsView({ shareLinks }: { shareLinks?: ReactNode }) {
  const t = useText("trips.edit.trip");
  const canEdit = useCanEdit();
  const { layout, model, tripId } = useTripContext();
  const [importing, setImporting] = useState(false);
  const { trip } = model;
  const countryName = useCountryNames();
  const formatDates = useTripDates();
  const [editing, setEditing] = useState(false);
  const [changingDates, setChangingDates] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const window = trip.travelWindow;
  const exact = window && "startDate" in window ? window : null;

  const isMember = model.audience === "member";
  const everyone = (
    <>
      {"resources" in trip && <ResourcesCard />}
      {isMember && <SaveOfflineCard trip={trip} tripId={tripId} />}
    </>
  );

  if (!canEdit) {
    return (
      <GuidePage description={t(layout === "plan" ? "settingsDescription" : "settingsTravelDescription")} icon={SettingsIcon} title={t("settingsTitle")}>
        {everyone}
        {layout === "plan" && <GuideEmpty>{t("readOnly")}</GuideEmpty>}
      </GuidePage>
    );
  }

  return (
    <GuidePage description={t("settingsDescription")} icon={SettingsIcon} title={t("settingsTitle")}>
      <SettingsCard
        action={(
          <Button color="secondary" size="sm" variant="outline" onClick={() => setEditing(true)}>
            <PencilIcon aria-hidden="true" />
            {t("editDetails")}
          </Button>
        )}
        title={t("title")}
      >
        <Facts
          items={[
            { label: t("name"), value: trip.title },
            { label: t("countries"), value: trip.countries.map(countryName).join(", ") || t("noCountries") },
            { label: t("timeZone"), value: trip.timeZone },
            { label: t("rentsCar"), value: trip.rentsCar ? t("yes") : t("no") },
          ]}
        />
        {trip.summary && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere text-muted-foreground">{trip.summary}</p>}
      </SettingsCard>
      <SettingsCard
        action={(
          <Button color="secondary" size="sm" variant="outline" onClick={() => setChangingDates(true)}>
            <CalendarRangeIcon aria-hidden="true" />
            {t("changeDates")}
          </Button>
        )}
        title={t("dates")}
      >
        <p className="text-sm">
          {formatDates({
            endDate: exact?.endDate ?? null,
            startDate: exact?.startDate ?? null,
            windowMonth: window && "month" in window ? window.month : null,
            windowYear: window && "month" in window ? window.year ?? null : null,
          })}
        </p>
        <p className="max-w-prose text-sm text-muted-foreground">{t("datesHint")}</p>
      </SettingsCard>
      {everyone}
      <SettingsCard title={t("transfer.title")}>
        <p className="max-w-prose text-sm text-muted-foreground">{t("transfer.description")}</p>
        <div className="flex flex-wrap gap-2">
          {/* A plain link: the export route answers with the file, so the page stays. No `download`
              attribute: with one, the redirect to sign-in after a session ends would be saved as a file. */}
          <a
            className={buttonClassName({
              className: "gap-2 [&_svg]:size-4", color: "secondary", size: "sm", variant: "outline",
            })}
            href={routes.tripExport(tripId)}
          >
            <DownloadIcon aria-hidden="true" />
            {t("transfer.export")}
          </a>
          <Button color="secondary" size="sm" variant="outline" onClick={() => setImporting(true)}>
            <FileUpIcon aria-hidden="true" />
            {t("transfer.import")}
          </Button>
        </div>
      </SettingsCard>
      {model.audience === "member" && <SnapshotsCard tripId={tripId} />}
      {shareLinks}
      <SettingsCard title={t("deleteCard.title")}>
        <p className="max-w-prose text-sm text-muted-foreground">{t("deleteCard.description")}</p>
        <Button className="self-start" color="destructive" size="sm" variant="outline" onClick={() => setDeleting(true)}>
          <Trash2Icon aria-hidden="true" />
          {t("deleteCard.action")}
        </Button>
      </SettingsCard>
      {model.audience === "member" && (
        <>
          <ImportTripDialog
            into={{ revision: model.revision, title: trip.title, tripId }}
            open={importing}
            onOpenChange={setImporting}
          />
          <DeleteTripDialog
            trip={deleting ? { id: tripId, revision: model.revision, title: trip.title } : null}
            onClose={() => setDeleting(false)}
            onDeleted={() => router.replace(routes.home)}
          />
        </>
      )}
      <ChangeDatesDialog open={changingDates} onOpenChange={setChangingDates} />
      {/* Mounted only while open, so the form starts from the latest trip each time. */}
      {editing && <TripDetailsSheet onClose={() => setEditing(false)} />}
    </GuidePage>
  );
}

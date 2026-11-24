"use client";

import {
  DownloadIcon, FileUpIcon, PencilIcon, SettingsIcon
} from "lucide-react";
import { useState } from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { useCountryNames } from "@/hooks/use-country-names";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { TripDetailsSheet } from "../edit/trip-details-sheet";
import { ImportTripDialog } from "../list/import-trip-dialog";
import { useTripDates } from "../list/use-trip-dates";
import { useCanEdit, useTripContext } from "../shell/trip-context";

import { Facts } from "./day/day-parts";
import { GuideEmpty, GuidePage } from "./guides/guide-page";

import type { ReactNode } from "react";

function SettingsCard({
  action, children, title,
}: { title: string, action?: ReactNode, children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-2xl border border-border bg-card px-4 py-5 shadow-xs sm:px-5">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {action && <div className="ms-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/**
 * Trip settings, in Plan for viewers who may edit: the trip's details (name,
 * summary, countries, time zone, rental car); its dates, which change
 * through their own flow (next work package); and Export and import: the
 * trip as a file, or replacing everything in it with a file.
 */
export function SettingsView() {
  const t = useText("trips.edit.trip");
  const canEdit = useCanEdit();
  const { model, tripId } = useTripContext();
  const [importing, setImporting] = useState(false);
  const { trip } = model;
  const countryName = useCountryNames();
  const formatDates = useTripDates();
  const [editing, setEditing] = useState(false);
  const window = trip.travelWindow;
  const exact = window && "startDate" in window ? window : null;

  if (!canEdit) {
    return (
      <GuidePage description={t("settingsDescription")} icon={SettingsIcon} title={t("settingsTitle")}>
        <GuideEmpty>{t("readOnly")}</GuideEmpty>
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
      <SettingsCard title={t("dates")}>
        <p className="text-sm">
          {formatDates({
            endDate: exact?.endDate ?? null,
            startDate: exact?.startDate ?? null,
            windowMonth: window && "month" in window ? window.month : null,
            windowYear: window && "month" in window ? window.year ?? null : null,
          })}
        </p>
        <p className="text-sm text-muted-foreground">{t("datesLater")}</p>
      </SettingsCard>
      <SettingsCard title={t("transfer.title")}>
        <p className="max-w-prose text-sm text-muted-foreground">{t("transfer.description")}</p>
        <div className="flex flex-wrap gap-2">
          {/* A plain download link: the export route answers with the file, so the page stays. */}
          <a
            download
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
      {model.audience === "member" && (
        <ImportTripDialog
          into={{ revision: model.revision, title: trip.title, tripId }}
          open={importing}
          onOpenChange={setImporting}
        />
      )}
      {/* Mounted only while open, so the form starts from the latest trip each time. */}
      {editing && <TripDetailsSheet onClose={() => setEditing(false)} />}
    </GuidePage>
  );
}

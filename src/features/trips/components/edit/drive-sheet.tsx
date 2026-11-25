"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useText } from "@/hooks/use-text";

import {
  driveChanges, driveProblem, driveRenumbersStops, driveValuesOf, newStop
} from "../../domain/edit/guide-changes";
import { TRIP_DOCUMENT_LIMITS } from "../../schema/limits";
import { useTripContext } from "../shell/trip-context";

import { useDeleteRecord } from "./delete-record-dialog";
import {
  FieldGroup, LinksField, MoreDetails, RowControls, SelectField, TextField, filledCount, moveInList
} from "./fields";
import { PlaceSelectField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useDayOptions } from "./use-edit-options";
import { useRecordVersion } from "./use-save-trip-changes";

import type { DriveValues, StopValues } from "../../domain/edit/guide-changes";
import type { NewPlace } from "../../domain/edit/new-place";
import type { TripDrivingPlan } from "../../schema/trip-document";

type StopsFieldProps = {
  stops: StopValues[],
  onChange: (stops: StopValues[]) => void,
  added: NewPlace[],
  onAddPlace: (place: NewPlace) => void,
  showErrors: boolean
};

/** The drive's stops in order: each with a label, an optional flag, a parking tip and a place. */
function StopsField({
  added, onAddPlace, onChange, showErrors, stops,
}: StopsFieldProps) {
  const t = useText("trips.edit.drive");
  const setStop = (index: number, patch: Partial<StopValues>) => onChange(stops.map((stop, at) => (at === index ? { ...stop, ...patch } : stop)));

  return (
    <div className="flex flex-col gap-3">
      {stops.length === 0 && <p className="text-sm text-muted-foreground">{t("noStops")}</p>}
      <ol className="flex flex-col gap-3">
        {stops.map((stop, index) => (
          <li key={stop.id} className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-xs font-semibold text-brand-text tabular-nums"
              >
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{stop.label || t("newStop")}</span>
              <RowControls
                index={index}
                label={stop.label || t("newStop")}
                length={stops.length}
                onMove={(from, to) => onChange(moveInList(stops, from, to))}
                onRemove={() => onChange(stops.filter((_, at) => at !== index))}
              />
            </div>
            <TextField
              required
              error={showErrors && !stop.label.trim() ? t("stopLabelRequired") : undefined}
              label={t("stopLabel")}
              value={stop.label}
              onChange={(label) => setStop(index, { label })}
            />
            <Checkbox checked={stop.optional} label={t("stopOptional")} onCheckedChange={(checked) => setStop(index, { optional: Boolean(checked) })} />
            <TextField multiline label={t("parkingTip")} rows={2} value={stop.parkingTip} onChange={(parkingTip) => setStop(index, { parkingTip })} />
            <PlaceSelectField
              added={added}
              label={t("stopPlace")}
              newPlaceKind="stop"
              value={stop.placeId}
              onAddPlace={onAddPlace}
              onChange={(placeId) => setStop(index, { placeId })}
            />
          </li>
        ))}
      </ol>
      {stops.length < TRIP_DOCUMENT_LIMITS.stopsPerPlan && (
        <Button
          className="self-start"
          color="secondary"
          size="sm"
          type="button"
          variant="outline"
          onClick={() => onChange([...stops, newStop()])}
        >
          <PlusIcon aria-hidden="true" />
          {t("addStop")}
        </Button>
      )}
    </div>
  );
}

/**
 * Adds or edits a drive: where from and to, how long, its stops in order
 * with parking tips, notes and links. A new drive can be set as a day's
 * drive straight away; otherwise a day picks it under Getting around.
 */
export function DriveSheet({ onClose, planId }: { planId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.drive");
  const { model, tripId } = useTripContext();
  const dayOptions = useDayOptions();
  const versionOf = useRecordVersion();
  const [newId] = useState(() => crypto.randomUUID());
  const plans = model.trip.drivingPlans as TripDrivingPlan[];
  const plan = plans.find((candidate) => candidate.id === planId) ?? null;
  const id = plan?.id ?? newId;
  const remove = useDeleteRecord("drivingPlan", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.drive.${plan ? id : "new"}`}
        initial={driveValuesOf(plan)}
        missing={planId !== null && !plan}
        privateTarget={{ id, type: "drivingPlan" }}
        title={plan ? t("editTitle") : t("addTitle")}
        toChanges={(values) => driveChanges({
          id, plan, sortOrder: plans.length, values, version: versionOf(id), versionOf,
        })}
        validate={driveProblem}
        wholeTrip={(values) => driveRenumbersStops(plan, values)}
        onClose={onClose}
        onDelete={plan ? remove.ask : undefined}
      >
        {({
          addPlace, newPlaces, set, showErrors, values,
        }) => {
          const problem = showErrors ? driveProblem(values) : null;
          const text = (key: keyof Omit<DriveValues, "links" | "stops">) => ({ onChange: (value: string) => set(key, value), value: values[key] });

          return (
            <>
              <TextField required error={problem === "titleRequired" ? t("titleRequired") : undefined} hint={t("titleHint")} label={t("title")} {...text("title")} />
              {!plan && (
                <SelectField
                  hint={t("dayHint")}
                  label={t("day")}
                  noneLabel={t("noDay")}
                  options={dayOptions}
                  value={values.sectionId}
                  onChange={(value) => set("sectionId", value)}
                />
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label={t("from")} {...text("originText")} />
                <TextField label={t("to")} {...text("destinationText")} />
              </div>
              <TextField hint={t("timeHint")} label={t("time")} {...text("estimatedTravel")} />
              <FieldGroup title={t("stops")}>
                <StopsField added={newPlaces} showErrors={showErrors} stops={values.stops} onAddPlace={addPlace} onChange={(stops) => set("stops", stops)} />
              </FieldGroup>
              <MoreDetails
                filled={filledCount([values.distance, values.originPlaceId, values.destinationPlaceId, values.notes, values.links.map((link) => link.url)])}
                hasError={problem === "linkInvalid"}
              >
                <TextField hint={t("distanceHint")} label={t("distance")} {...text("distance")} />
                <PlaceSelectField
                  added={newPlaces}
                  hint={t("originPlaceHint")}
                  label={t("originPlace")}
                  value={values.originPlaceId}
                  onAddPlace={addPlace}
                  onChange={(value) => set("originPlaceId", value)}
                />
                <PlaceSelectField
                  added={newPlaces}
                  label={t("destinationPlace")}
                  value={values.destinationPlaceId}
                  onAddPlace={addPlace}
                  onChange={(value) => set("destinationPlaceId", value)}
                />
                <TextField multiline hint={t("notesHint")} label={t("notes")} {...text("notes")} />
                <LinksField
                  error={problem === "linkInvalid" ? t("linkInvalid") : undefined}
                  label={t("links")}
                  values={values.links}
                  onChange={(links) => set("links", links)}
                />
              </MoreDetails>
            </>
          );
        }}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

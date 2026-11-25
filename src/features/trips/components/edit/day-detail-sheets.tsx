"use client";

import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";

import { detailsWith, weatherPlaceChanges } from "../../domain/edit/day-changes";
import { isHttpUrl } from "../../domain/edit/record-changes";
import { TRIP_DOCUMENT_LIMITS } from "../../schema/limits";
import { useTripContext } from "../shell/trip-context";

import {
  RowControls, TextField, TextListField, moveInList, useRowKeys
} from "./fields";
import { PlaceListField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useDaySave } from "./use-day-save";

import type { DaySheetProps } from "./use-day-save";
import type { DayDetails } from "../../schema/trip-document";

/**
 * Sheets for what a day holds besides its overview and night: optional
 * ideas, Plan B, walks (each kept in the day's details) and weather.
 */

function DetailsSheet<K extends keyof DayDetails>({
  children, detail, onClose, section, title, validate,
}: DaySheetProps & {
  detail: K,
  title: string,
  validate?: (value: DayDetails[K]) => string | null,
  children: (value: DayDetails[K], set: (value: DayDetails[K]) => void, showErrors: boolean) => React.ReactNode
}) {
  const { tripId } = useTripContext();
  const update = useDaySave(section);
  const initial = { value: section.details[detail] };

  return (
    <RecordSheet
      draftKey={`${tripId}.day.${section.id}.${String(detail)}`}
      initial={initial}
      title={title}
      toChanges={(values) => {
        const details = detailsWith(section.details, { [detail]: values.value } as Partial<DayDetails>);

        return JSON.stringify(details) === JSON.stringify(detailsWith(section.details, {})) ? [] : update({ details });
      }}
      validate={validate ? (values) => validate(values.value) : undefined}
      onClose={onClose}
    >
      {({ set, showErrors, values }) => children(values.value, (value) => set("value", value), showErrors)}
    </RecordSheet>
  );
}

type Walk = NonNullable<DayDetails["walks"]>[number];

/** A walk whose link isn't an http(s) address blocks the save. */
function walksProblem(walks: Walk[] | undefined): "linkInvalid" | null {
  return (walks ?? []).some((walk) => walk.link?.trim() && !isHttpUrl(walk.link)) ? "linkInvalid" : null;
}

/** Each walk as a small card of fields, reorderable. */
function WalksEditor({ onChange, showErrors, walks }: { walks: Walk[], onChange: (walks: Walk[]) => void, showErrors: boolean }) {
  const t = useText("trips.edit.day");
  const tWalk = useText("trips.trip.day.walk");
  const tPlace = useText("trips.edit.place");
  const setWalk = (index: number, patch: Partial<Walk>) => onChange(walks.map((walk, at) => (at === index ? { ...walk, ...patch } : walk)));
  const rows = useRowKeys(walks.length);

  return (
    <div className="flex flex-col gap-4">
      {walks.map((walk, index) => (
        <div key={rows.keys[index]} className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{walk.name || t("newWalk")}</span>
            <RowControls
              index={index}
              label={walk.name || t("newWalk")}
              length={walks.length}
              onMove={(from, to) => {
                rows.move(from, to);
                onChange(moveInList(walks, from, to));
              }}
              onRemove={() => {
                rows.remove(index);
                onChange(walks.filter((_, at) => at !== index));
              }}
            />
          </div>
          <TextField label={t("walkName")} value={walk.name} onChange={(value) => setWalk(index, { name: value })} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label={tWalk("grade")} value={walk.grade ?? ""} onChange={(value) => setWalk(index, { grade: value })} />
            <TextField label={tWalk("distance")} value={walk.distance ?? ""} onChange={(value) => setWalk(index, { distance: value })} />
            <TextField label={tWalk("duration")} value={walk.duration ?? ""} onChange={(value) => setWalk(index, { duration: value })} />
            <TextField label={tWalk("terrain")} value={walk.terrain ?? ""} onChange={(value) => setWalk(index, { terrain: value })} />
          </div>
          <TextField multiline label={t("walkNotes")} rows={2} value={walk.notes ?? ""} onChange={(value) => setWalk(index, { notes: value })} />
          <TextField
            error={showErrors && walk.link?.trim() && !isHttpUrl(walk.link) ? t("walkLinkInvalid") : undefined}
            inputMode="url"
            label={t("walkLink")}
            placeholder="https://"
            value={walk.link ?? ""}
            onChange={(value) => setWalk(index, { link: value })}
          />
        </div>
      ))}
      {walks.length < TRIP_DOCUMENT_LIMITS.walks
        ? (
          <Button className="self-start" color="secondary" type="button" variant="outline" onClick={() => onChange([...walks, { name: "" }])}>
            <PlusIcon aria-hidden="true" />
            {t("addWalk")}
          </Button>
        )
        : <p className="text-sm text-muted-foreground">{tPlace("max", { max: TRIP_DOCUMENT_LIMITS.walks })}</p>}
    </div>
  );
}

/** The day's forecast note and its weather places (up to 10, in order). */
export function WeatherSheet({ onClose, section }: DaySheetProps) {
  const t = useText("trips.edit.day");
  const { tripId } = useTripContext();
  const update = useDaySave(section);
  const initial = {
    forecastText: section.details.weather?.forecastText ?? "",
    weatherPlaceIds: section.weatherPlaceIds,
  };

  return (
    <RecordSheet
      draftKey={`${tripId}.day.${section.id}.weather`}
      initial={initial}
      title={t("weatherTitle")}
      toChanges={(values) => {
        const details = detailsWith(section.details, {
          weather: { ...section.details.weather, forecastText: values.forecastText },
        });

        return [
          ...(JSON.stringify(details) === JSON.stringify(detailsWith(section.details, {})) ? [] : update({ details })),
          ...weatherPlaceChanges(section.id, section.weatherPlaceIds, values.weatherPlaceIds),
        ];
      }}
      onClose={onClose}
    >
      {({ addPlace, newPlaces, set, values }) => (
        <>
          <TextField
            multiline
            hint={t("forecastHint")}
            label={t("forecast")}
            rows={2}
            value={values.forecastText}
            onChange={(value) => set("forecastText", value)}
          />
          <PlaceListField
            added={newPlaces}
            hint={t("weatherPlacesHint")}
            label={t("weatherPlaces")}
            max={TRIP_DOCUMENT_LIMITS.weatherPlacesPerSection}
            newPlaceKind="weather"
            values={values.weatherPlaceIds}
            onAddPlace={addPlace}
            onChange={(ids) => set("weatherPlaceIds", ids)}
          />
        </>
      )}
    </RecordSheet>
  );
}

export function IdeasSheet({ onClose, section }: DaySheetProps) {
  const t = useText("trips.edit.day");

  return (
    <DetailsSheet detail="optionalIdeas" section={section} title={t("ideasTitle")} onClose={onClose}>
      {(ideas, set) => <TextListField addLabel={t("addIdea")} label={t("ideas")} max={TRIP_DOCUMENT_LIMITS.optionalIdeas} values={ideas ?? []} onChange={set} />}
    </DetailsSheet>
  );
}

/** A Plan B needs its text once a trigger is given. */
export function PlanBSheet({ onClose, section }: DaySheetProps) {
  const t = useText("trips.edit.day");

  return (
    <DetailsSheet
      detail="planB"
      section={section}
      title={t("planBTitle")}
      validate={(planB) => (planB?.trigger?.trim() && !planB.text.trim() ? "planBTextRequired" : null)}
      onClose={onClose}
    >
      {(planB, set, showErrors) => (
        <>
          <TextField
            hint={t("planBTriggerHint")}
            label={t("planBTrigger")}
            value={planB?.trigger ?? ""}
            onChange={(trigger) => set({ text: planB?.text ?? "", trigger })}
          />
          <TextField
            multiline
            required
            error={showErrors && planB?.trigger?.trim() && !planB.text.trim() ? t("planBTextRequired") : undefined}
            label={t("planBText")}
            value={planB?.text ?? ""}
            onChange={(text) => set({ ...planB, text })}
          />
        </>
      )}
    </DetailsSheet>
  );
}

export function WalksSheet({ onClose, section }: DaySheetProps) {
  const t = useText("trips.edit.day");

  return (
    <DetailsSheet detail="walks" section={section} title={t("walksTitle")} validate={walksProblem} onClose={onClose}>
      {(walks, set, showErrors) => <WalksEditor showErrors={showErrors} walks={walks ?? []} onChange={set} />}
    </DetailsSheet>
  );
}

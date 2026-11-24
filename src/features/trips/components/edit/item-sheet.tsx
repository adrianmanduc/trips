"use client";

import { useState } from "react";

import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { TimeZonePicker } from "@/components/common/time-zone-picker";
import { useText } from "@/hooks/use-text";

import {
  itemChanges, itemProblem, itemSaveRenumbers, itemValuesOf
} from "../../domain/edit/item-changes";
import { TRIP_DOCUMENT_LIMITS } from "../../schema/limits";
import { itemTypeSchema } from "../../schema/trip-document";
import { FormField } from "../list/form-field";
import { useTripContext } from "../shell/trip-context";
import { useDayLabel } from "../views/use-day-label";

import {
  DateInputField, FieldGroup, LinksField, SelectField, TextField, TimeInputField
} from "./fields";
import { PlaceListField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useRecordVersion, useSaveTripChanges } from "./use-save-trip-changes";

import type { ItemValues } from "../../domain/edit/item-changes";
import type { TripChange } from "../../schema/trip-changes";
import type { TripItem, TripSection } from "../../schema/trip-document";

const PRIORITIES = ["must", "flexible", "optional", "booked"] as const;

type ItemSheetProps = {
  /** The day the entry is on (or is added to). */
  sectionId: string,
  /** The entry to edit; null adds a new one at the end of the day. */
  itemId: string | null,
  onClose: () => void
};

/**
 * Adds or edits one timeline entry. The time comes first, so changing a time
 * takes two taps from the day. Places are the venue, or a meal slot's
 * options in order. "Day" moves the entry to the end of another day.
 */
export function ItemSheet({ itemId, onClose, sectionId }: ItemSheetProps) {
  const t = useText("trips.edit.item");
  const tDay = useText("trips.trip.day");
  const { days, model, tripId } = useTripContext();
  const labelOf = useDayLabel();
  const versionOf = useRecordVersion();
  const deleter = useSaveTripChanges();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newId] = useState(() => crypto.randomUUID());
  const sections = model.trip.sections as TripSection[];
  const section = sections.find((candidate) => candidate.id === sectionId);
  const item: TripItem | null = (section?.items.find((candidate) => candidate.id === itemId) as TripItem | undefined) ?? null;
  const id = item?.id ?? newId;
  const initial = itemValuesOf(item, sectionId);
  const otherIdsOn = (daySectionId: string) => (sections.find((candidate) => candidate.id === daySectionId)?.items ?? [])
    .map((candidate) => candidate.id)
    .filter((candidateId) => candidateId !== id);

  const toChanges = (values: ItemValues): TripChange[] => itemChanges({
    id, item, originalSectionId: sectionId, targetItemIds: otherIdsOn(values.sectionId), values, version: versionOf(id),
  });

  const remove = async () => {
    const version = versionOf(id);
    const change = { entity: "item", id, op: "delete", ...(version === undefined ? {} : { expectedVersion: version }) } as TripChange;

    if (await deleter.save([change])) {
      onClose();
    }
  };

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.item.${item ? id : `new.${sectionId}`}`}
        initial={initial}
        privateTarget={{ id: id, type: "item" }}
        title={item ? t("editTitle") : t("addTitle")}
        toChanges={toChanges}
        validate={itemProblem}
        wholeTrip={(values) => itemSaveRenumbers(item, sectionId, values)}
        onClose={onClose}
        onDelete={item ? () => setConfirmDelete(true) : undefined}
      >
        {({
          addPlace, newPlaces, set, showErrors, values,
        }) => {
          const problem = showErrors ? itemProblem(values) : null;
          const setTime = (key: "startDate" | "startTime" | "endDate" | "endTime" | "startTimeZone" | "endTimeZone") => (value: string) => set(key, value);

          return (
            <>
              <TextField hint={t("timeHint")} label={t("time")} value={values.timeLabel} onChange={(value) => set("timeLabel", value)} />
              <TextField
                error={problem === "titleRequired" ? t("titleRequired") : undefined}
                label={t("title")}
                value={values.title}
                onChange={(value) => set("title", value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  label={t("type")}
                  options={itemTypeSchema.options.map((type) => ({ label: t(`types.${type}`), value: type }))}
                  value={values.type}
                  onChange={(value) => set("type", value as ItemValues["type"])}
                />
                <SelectField
                  label={t("priority")}
                  noneLabel={t("noPriority")}
                  options={PRIORITIES.map((priority) => ({ label: tDay(`priority.${priority}`), value: priority }))}
                  value={values.priority}
                  onChange={(value) => set("priority", value)}
                />
              </div>
              <TextField multiline label={t("description")} value={values.description} onChange={(value) => set("description", value)} />
              <PlaceListField
                added={newPlaces}
                hint={values.type === "meal" ? t("optionsHint") : t("placesHint")}
                label={values.type === "meal" ? t("options") : t("places")}
                max={TRIP_DOCUMENT_LIMITS.placesPerItem}
                newPlaceKind={values.type === "meal" ? "restaurant" : "other"}
                values={values.placeIds}
                onAddPlace={addPlace}
                onChange={(placeIds) => set("placeIds", placeIds)}
              />
              <FieldGroup title={t("whereTitle")}>
                <TextField hint={t("locationHint")} label={t("location")} value={values.location} onChange={(value) => set("location", value)} />
                <TextField hint={t("googlePlaceIdHint")} label={t("googlePlaceId")} value={values.googlePlaceId} onChange={(value) => set("googlePlaceId", value)} />
              </FieldGroup>
              <LinksField
                error={problem === "linkInvalid" ? t("linkInvalid") : undefined}
                label={t("links")}
                values={values.links}
                onChange={(links) => set("links", links)}
              />
              <FieldGroup title={t("exactTimes")}>
                <p className="-mt-2 text-sm text-muted-foreground">{t("exactTimesHint")}</p>
                <div className="grid grid-cols-2 gap-3">
                  <DateInputField label={t("startDate")} value={values.startDate} onChange={setTime("startDate")} />
                  <TimeInputField label={t("startTime")} value={values.startTime} onChange={setTime("startTime")} />
                  <DateInputField label={t("endDate")} value={values.endDate} onChange={setTime("endDate")} />
                  <TimeInputField
                    error={problem === "endWithoutStart" ? t("endWithoutStart") : undefined}
                    label={t("endTime")}
                    value={values.endTime}
                    onChange={setTime("endTime")}
                  />
                </div>
                {(values.startTime || values.endTime) && (
                  <FormField hint={t("timeZoneHint")} label={t("timeZone")}>
                    {(control) => (
                      <TimeZonePicker
                        {...control}
                        value={values.startTimeZone || model.trip.timeZone}
                        onChange={(zone) => {
                          set("startTimeZone", zone);
                          set("endTimeZone", zone);
                        }}
                      />
                    )}
                  </FormField>
                )}
              </FieldGroup>
              <FieldGroup title={t("connections")}>
                <SelectField
                  hint={t("dayHint")}
                  label={t("day")}
                  options={days.map((day) => ({
                    label: [day.dayNumber === null ? null : tDay("number", { number: day.dayNumber }), labelOf(day).title].filter(Boolean).join(" · "),
                    value: day.sectionId,
                  }))}
                  value={values.sectionId}
                  onChange={(value) => set("sectionId", value)}
                />
                <SelectField
                  label={t("hotel")}
                  noneLabel={t("none")}
                  options={model.trip.accommodations.map((hotel) => ({ label: hotel.name, value: hotel.id }))}
                  value={values.accommodationId}
                  onChange={(value) => set("accommodationId", value)}
                />
                {model.trip.rentsCar && (
                  <SelectField
                    label={t("drive")}
                    noneLabel={t("none")}
                    options={model.trip.drivingPlans.map((plan) => ({ label: plan.title, value: plan.id }))}
                    value={values.drivingPlanId}
                    onChange={(value) => set("drivingPlanId", value)}
                  />
                )}
              </FieldGroup>
            </>
          );
        }}
      </RecordSheet>
      <ConfirmationDialog
        cancelLabel={t("keep")}
        confirmLabel={t("deleteConfirm")}
        description={t("deleteDescription")}
        open={confirmDelete}
        title={t("deleteTitle")}
        onConfirm={() => void remove()}
        onOpenChange={setConfirmDelete}
      />
    </>
  );
}

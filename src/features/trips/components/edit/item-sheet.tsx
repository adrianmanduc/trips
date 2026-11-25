"use client";

import { useState } from "react";

import { FormField } from "@/components/common/form-field";
import { TimeZonePicker } from "@/components/common/time-zone-picker";
import { Checkbox } from "@/components/ui/checkbox";
import { useText } from "@/hooks/use-text";

import {
  itemChanges, itemProblem, itemSaveRenumbers, itemValuesOf
} from "../../domain/edit/item-changes";
import { TRIP_DOCUMENT_LIMITS } from "../../schema/limits";
import { itemTypeSchema } from "../../schema/trip-document";
import { useMemberTrip } from "../shell/trip-context";

import { useDeleteRecord } from "./delete-record-dialog";
import {
  DateInputField, FieldGroup, LinksField, MoreDetails, SelectField, TextField, TimeInputField, filledCount
} from "./fields";
import { PlaceListField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useDayOptions } from "./use-edit-options";
import { useRecordVersion } from "./use-save-trip-changes";

import type { ItemValues } from "../../domain/edit/item-changes";
import type { TripChange } from "../../schema/trip-changes";
import type { TripItem } from "../../schema/trip-document";

const PRIORITIES = ["must", "flexible", "optional", "booked"] as const;

/**
 * The zone of an entry's exact times: one zone for both ends, or, for a
 * flight that lands in another zone, a zone for each end. "Arrives in a
 * different time zone" splits them; unticking it puts the end back in the
 * start's zone.
 */
function TimeZoneFields({
  endZone, onChange, startZone,
}: { startZone: string, endZone: string, onChange: (startZone: string, endZone: string) => void }) {
  const t = useText("trips.edit.item");
  // Split only while the zones differ, so the box always matches what's saved.
  const [split, setSplit] = useState(() => Boolean(endZone) && endZone !== startZone);

  return (
    <div className="flex flex-col gap-3">
      {split
        ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={t("startTimeZone")}>
              {(control) => <TimeZonePicker {...control} value={startZone} onChange={(zone) => onChange(zone, endZone || startZone)} />}
            </FormField>
            <FormField label={t("endTimeZone")}>
              {(control) => <TimeZonePicker {...control} value={endZone || startZone} onChange={(zone) => onChange(startZone, zone)} />}
            </FormField>
          </div>
        )
        : (
          <FormField hint={t("timeZoneHint")} label={t("timeZone")}>
            {(control) => <TimeZonePicker {...control} value={startZone} onChange={(zone) => onChange(zone, zone)} />}
          </FormField>
        )}
      <Checkbox
        checked={split}
        label={t("otherArrivalZone")}
        onCheckedChange={(checked) => {
          setSplit(Boolean(checked));

          // Ticking saves the end's zone (the start's for now) so the end picker shows a real
          // value; unticking writes only when the end really was in another zone.
          if (checked) {
            onChange(startZone, endZone || startZone);
          } else if (endZone && endZone !== startZone) {
            onChange(startZone, startZone);
          }
        }}
      />
    </div>
  );
}

type ItemSheetProps = {
  /** The day the entry is on (or is added to). */
  sectionId: string,
  /** The entry to edit; null adds a new one at the end of the day. */
  itemId: string | null,
  onClose: () => void
};

/**
 * Adds or edits one timeline entry: when, what, its places (the venue, or a
 * meal slot's options in order) and details up front, so changing a time
 * takes two taps from the day. Type, priority, location, links, exact times
 * and the entry's day, hotel and drive are under More details ("Day" moves
 * the entry to the end of another day).
 */
export function ItemSheet({ itemId, onClose, sectionId }: ItemSheetProps) {
  const t = useText("trips.edit.item");
  const tDay = useText("trips.trip.day");
  const { model, tripId } = useMemberTrip();
  const dayOptions = useDayOptions();
  const versionOf = useRecordVersion();
  const [newId] = useState(() => crypto.randomUUID());
  const { sections } = model.trip;
  const section = sections.find((candidate) => candidate.id === sectionId);
  const item: TripItem | null = (section?.items.find((candidate) => candidate.id === itemId) as TripItem | undefined) ?? null;
  const id = item?.id ?? newId;
  const remove = useDeleteRecord("item", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });
  const initial = itemValuesOf(item, sectionId);
  const otherIdsOn = (daySectionId: string) => (sections.find((candidate) => candidate.id === daySectionId)?.items ?? [])
    .map((candidate) => candidate.id)
    .filter((candidateId) => candidateId !== id);

  const toChanges = (values: ItemValues): TripChange[] => itemChanges({
    id, item, originalSectionId: sectionId, targetItemIds: otherIdsOn(values.sectionId), values, version: versionOf(id),
  });

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.item.${item ? id : `new.${sectionId}`}`}
        initial={initial}
        missing={itemId !== null && !item}
        privateTarget={{ id, type: "item" }}
        title={item ? t("editTitle") : t("addTitle")}
        toChanges={toChanges}
        validate={itemProblem}
        wholeTrip={(values) => itemSaveRenumbers(item, sectionId, values)}
        onClose={onClose}
        onDelete={item ? remove.ask : undefined}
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
                required
                error={problem === "titleRequired" ? t("titleRequired") : undefined}
                label={t("title")}
                value={values.title}
                onChange={(value) => set("title", value)}
              />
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
              <TextField multiline label={t("description")} value={values.description} onChange={(value) => set("description", value)} />
              <MoreDetails
                filled={filledCount([
                  values.priority, values.location, values.googlePlaceId, values.links.map((link) => link.url), values.startDate, values.startTime,
                  values.endDate, values.endTime, values.accommodationId, values.drivingPlanId,
                ])}
                hasError={problem === "linkInvalid" || problem === "endWithoutStart"}
              >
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
                    <TimeZoneFields
                      endZone={values.endTimeZone}
                      startZone={values.startTimeZone || model.trip.timeZone}
                      onChange={(startZone, endZone) => {
                        set("startTimeZone", startZone);
                        set("endTimeZone", endZone);
                      }}
                    />
                  )}
                </FieldGroup>
                <FieldGroup title={t("connections")}>
                  <SelectField
                    hint={t("dayHint")}
                    label={t("day")}
                    options={dayOptions}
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
              </MoreDetails>
            </>
          );
        }}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

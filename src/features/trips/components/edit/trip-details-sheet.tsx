"use client";

import { CountryPicker } from "@/components/common/country-picker";
import { FormField } from "@/components/common/form-field";
import { TimeZonePicker } from "@/components/common/time-zone-picker";
import { useText } from "@/hooks/use-text";

import { diffFields } from "../../domain/edit/diff-fields";
import { useTripContext } from "../shell/trip-context";

import { SwitchRow, TextField } from "./fields";
import { RecordSheet } from "./record-sheet";

import type { TripChange } from "../../schema/trip-changes";

type DetailsValues = {
  title: string,
  summary: string,
  countries: string[],
  timeZone: string,
  rentsCar: boolean
};

/** The trip update that saves the changed details (none when nothing changed). */
function detailsChanges(initial: DetailsValues, values: DetailsValues): TripChange[] {
  const changed = diffFields(initial, values);
  // An emptied country list is a list, not a cleared field.
  const fields = { ...changed, ...("countries" in changed ? { countries: values.countries } : {}) };

  return Object.keys(fields).length > 0 ? [{ entity: "trip", fields, op: "update" } as TripChange] : [];
}

/**
 * The trip's own details: name, summary, countries, time zone and whether a
 * car is rented. Trip fields carry no version of their own, so the save
 * checks the trip's revision.
 */
export function TripDetailsSheet({ onClose }: { onClose: () => void }) {
  const t = useText("trips.edit.trip");
  const tEdit = useText("trips.edit");
  const { model, tripId } = useTripContext();
  const { trip } = model;
  const initial: DetailsValues = {
    countries: [...trip.countries], rentsCar: trip.rentsCar, summary: trip.summary ?? "", timeZone: trip.timeZone, title: trip.title,
  };

  return (
    <RecordSheet
      wholeTrip
      draftKey={`${tripId}.trip.details`}
      initial={initial}
      title={t("title")}
      toChanges={(values) => detailsChanges(initial, values)}
      validate={(values) => (values.title.trim() ? null : "titleRequired")}
      onClose={onClose}
    >
      {({ set, showErrors, values }) => (
        <>
          <TextField
            required
            error={showErrors && !values.title.trim() ? tEdit("required") : undefined}
            label={t("name")}
            value={values.title}
            onChange={(value) => set("title", value)}
          />
          <TextField multiline hint={t("summaryHint")} label={t("summary")} value={values.summary} onChange={(value) => set("summary", value)} />
          <FormField hint={t("countriesHint")} label={t("countries")}>
            {(control) => <CountryPicker {...control} value={values.countries} onChange={(codes) => set("countries", codes)} />}
          </FormField>
          <FormField hint={t("timeZoneHint")} label={t("timeZone")}>
            {(control) => <TimeZonePicker {...control} value={values.timeZone} onChange={(zone) => set("timeZone", zone)} />}
          </FormField>
          <SwitchRow checked={values.rentsCar} description={t("rentsCarHint")} label={t("rentsCar")} onChange={(on) => set("rentsCar", on)} />
        </>
      )}
    </RecordSheet>
  );
}

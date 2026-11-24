"use client";

import { CountryPicker } from "@/components/common/country-picker";
import { TimeZonePicker } from "@/components/common/time-zone-picker";
import { useText } from "@/hooks/use-text";

import { diffFields } from "../../domain/edit/diff-fields";
import { FormField } from "../list/form-field";
import { useTripContext } from "../shell/trip-context";

import { EditSheet } from "./edit-sheet";
import { SwitchRow, TextField } from "./fields";
import { useEditDraft } from "./use-edit-draft";
import { useSaveTripChanges } from "./use-save-trip-changes";

import type { TripChange } from "../../schema/trip-changes";

type DetailsValues = {
  title: string,
  summary: string,
  countries: string[],
  timeZone: string,
  rentsCar: boolean
};

/** The trip's own details: name, summary, countries, time zone and whether a car is rented. */
export function TripDetailsSheet({ onClose, open }: { open: boolean, onClose: () => void }) {
  const t = useText("trips.edit.trip");
  const tEdit = useText("trips.edit");
  const { model, tripId } = useTripContext();
  const { trip } = model;
  const initial: DetailsValues = {
    countries: [...trip.countries], rentsCar: trip.rentsCar, summary: trip.summary ?? "", timeZone: trip.timeZone, title: trip.title,
  };
  const draft = useEditDraft(`trip.${tripId}.details`, initial);
  const saver = useSaveTripChanges();
  const values = draft.value;
  const changed = diffFields(initial, values);
  const titleMissing = !values.title.trim();

  const save = async () => {
    if (titleMissing) {
      return;
    }

    // An emptied country list is a list, not a cleared field.
    const fields = { ...changed, ...("countries" in changed ? { countries: values.countries } : {}) };
    const changes: TripChange[] = Object.keys(fields).length > 0 ? [{ entity: "trip", fields, op: "update" } as TripChange] : [];

    // Trip fields carry no version of their own, so the save checks the trip's revision.
    if (await saver.save(changes, { wholeTrip: true })) {
      draft.clear();
      onClose();
    }
  };

  const set = <K extends keyof DetailsValues>(key: K, value: DetailsValues[K]) => draft.set((current) => ({ ...current, [key]: value }));

  return (
    <EditSheet
      error={saver.error}
      formError={saver.error?.kind === "invalid" ? tEdit("invalid") : null}
      isDirty={Object.keys(changed).length > 0}
      isSaving={saver.isSaving}
      open={open}
      restored={draft.restored}
      title={t("title")}
      onClose={onClose}
      onDiscard={draft.discard}
      onReload={saver.reload}
      onSave={() => void save()}
    >
      <TextField error={titleMissing ? tEdit("required") : undefined} label={t("name")} value={values.title} onChange={(value) => set("title", value)} />
      <TextField multiline hint={t("summaryHint")} label={t("summary")} value={values.summary} onChange={(value) => set("summary", value)} />
      <FormField hint={t("countriesHint")} label={t("countries")}>
        {(control) => <CountryPicker {...control} value={values.countries} onChange={(codes) => set("countries", codes)} />}
      </FormField>
      <FormField hint={t("timeZoneHint")} label={t("timeZone")}>
        {(control) => <TimeZonePicker {...control} value={values.timeZone} onChange={(zone) => set("timeZone", zone)} />}
      </FormField>
      <SwitchRow checked={values.rentsCar} description={t("rentsCarHint")} label={t("rentsCar")} onChange={(on) => set("rentsCar", on)} />
    </EditSheet>
  );
}

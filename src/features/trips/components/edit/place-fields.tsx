"use client";

import { MapPinPlusIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";

import { isHttpsUrl } from "../../domain/edit/record-changes";
import { useTripContext } from "../shell/trip-context";

import {
  RowControls, SelectField, TextField, moveInList
} from "./fields";

import type { NewPlace } from "../../domain/edit/new-place";
import type { TripPlace } from "../../schema/trip-document";

type PlaceLike = { id: string, name: string, locality?: string };

/** The trip's places plus those added in this sheet, labelled "Name · locality". */
export function usePlaceOptions(added: NewPlace[]) {
  const { model } = useTripContext();
  const places: PlaceLike[] = [...model.trip.places, ...added];

  return places.map((place) => ({ label: [place.name, place.locality].filter(Boolean).join(" · "), value: place.id }));
}

/** A short inline form that adds a new place to the sheet's pending places. */
function NewPlaceForm({ kind, onAdd, onCancel }: { kind: TripPlace["kind"], onAdd: (place: NewPlace) => void, onCancel: () => void }) {
  const t = useText("trips.edit.place");
  const [name, setName] = useState("");
  const [locality, setLocality] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const invalidLink = mapsUrl.trim() !== "" && !isHttpsUrl(mapsUrl);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3">
      <TextField required label={t("name")} value={name} onChange={setName} />
      <TextField label={t("locality")} value={locality} onChange={setLocality} />
      <TextField
        error={invalidLink ? t("linkInvalid") : undefined}
        hint={t("mapsLinkHint")}
        inputMode="url"
        label={t("mapsLink")}
        value={mapsUrl}
        onChange={setMapsUrl}
      />
      <div className="flex justify-end gap-2">
        <Button color="secondary" size="sm" type="button" variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
        <Button
          disabled={!name.trim() || invalidLink}
          size="sm"
          type="button"
          onClick={() => onAdd({
            id: crypto.randomUUID(), kind, locality: locality.trim() || undefined, mapsUrl: mapsUrl.trim() || undefined, name: name.trim(),
          })}
        >
          {t("add")}
        </Button>
      </div>
    </div>
  );
}

type PlaceSelectFieldProps = {
  label: string,
  hint?: string,
  value: string,
  onChange: (placeId: string) => void,
  /** Places created in this sheet so far; a new one is appended through `onAddPlace`. */
  added: NewPlace[],
  onAddPlace: (place: NewPlace) => void,
  newPlaceKind?: TripPlace["kind"]
};

/** Picks one of the trip's places (or none), or creates a new one on the spot. */
export function PlaceSelectField({
  added, hint, label, newPlaceKind = "other", onAddPlace, onChange, value,
}: PlaceSelectFieldProps) {
  const t = useText("trips.edit.place");
  const options = usePlaceOptions(added);
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <SelectField
        hint={hint}
        label={label}
        noneLabel={t("none")}
        options={options}
        value={value}
        onChange={onChange}
      />
      {creating
        ? (
          <NewPlaceForm
            kind={newPlaceKind}
            onAdd={(place) => {
              onAddPlace(place);
              onChange(place.id);
              setCreating(false);
            }}
            onCancel={() => setCreating(false)}
          />
        )
        : (
          <Button
            className="self-start"
            color="secondary"
            size="sm"
            type="button"
            variant="ghost"
            onClick={() => setCreating(true)}
          >
            <MapPinPlusIcon aria-hidden="true" />
            {t("new")}
          </Button>
        )}
    </div>
  );
}

/** An ordered list of the trip's places (up to `max`), e.g. a day's weather places. */
export function PlaceListField({
  added, hint, label, max, newPlaceKind = "other", onAddPlace, onChange, values,
}: Omit<PlaceSelectFieldProps, "value" | "onChange"> & { values: string[], onChange: (placeIds: string[]) => void, max: number }) {
  const t = useText("trips.edit.place");
  const options = usePlaceOptions(added);
  const nameOf = (id: string) => options.find((option) => option.value === id)?.label ?? id;
  const available = options.filter((option) => !values.includes(option.value));
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {values.length > 0 && (
        <ol className="flex flex-col gap-1">
          {values.map((id, index) => (
            <li key={id} className="flex items-center gap-2 rounded-lg border border-border bg-background/60 ps-3">
              <span className="min-w-0 flex-1 truncate text-sm">{nameOf(id)}</span>
              <RowControls
                index={index}
                label={nameOf(id)}
                length={values.length}
                onMove={(from, to) => onChange(moveInList(values, from, to))}
                onRemove={() => onChange(values.filter((value) => value !== id))}
              />
            </li>
          ))}
        </ol>
      )}
      {values.length < max && available.length > 0 && (
        <SelectField
          label={t("addExisting")}
          options={available}
          value=""
          onChange={(id) => id && onChange([...values, id])}
        />
      )}
      {values.length < max && (creating
        ? (
          <NewPlaceForm
            kind={newPlaceKind}
            onAdd={(place) => {
              onAddPlace(place);
              onChange([...values, place.id]);
              setCreating(false);
            }}
            onCancel={() => setCreating(false)}
          />
        )
        : (
          <Button
            className="self-start"
            color="secondary"
            size="sm"
            type="button"
            variant="ghost"
            onClick={() => setCreating(true)}
          >
            <PlusIcon aria-hidden="true" />
            {t("new")}
          </Button>
        ))}
      {values.length >= max && <p className="text-sm text-muted-foreground">{t("max", { max })}</p>}
    </div>
  );
}

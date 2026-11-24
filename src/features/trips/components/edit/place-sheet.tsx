"use client";

import { useState } from "react";

import { useText } from "@/hooks/use-text";

import {
  placeChanges, placeProblem, placeValuesOf
} from "../../domain/edit/guide-changes";
import { placeKindSchema } from "../../schema/trip-document";
import { useTripContext } from "../shell/trip-context";

import { DeleteRecordDialog } from "./delete-record-dialog";
import {
  FieldGroup, LinksField, SelectField, TextField, TextListField
} from "./fields";
import { RecordSheet } from "./record-sheet";
import { useRecordVersion } from "./use-save-trip-changes";

import type { PlaceValues } from "../../domain/edit/guide-changes";
import type { TripPlace } from "../../schema/trip-document";

/**
 * Adds or edits one of the trip's places (a restaurant, café, sight,
 * parking, ...): where it is, which meals it suits, the planner's note,
 * links, and a Google Maps link that pins it.
 */
export function PlaceSheet({ onClose, placeId }: { placeId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.placeSheet");
  const { model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newId] = useState(() => crypto.randomUUID());
  const places = model.trip.places as TripPlace[];
  const place = places.find((candidate) => candidate.id === placeId) ?? null;
  const id = place?.id ?? newId;

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.place.${place ? id : "new"}`}
        initial={placeValuesOf(place)}
        missing={placeId !== null && !place}
        privateTarget={{ id, type: "place" }}
        title={place ? t("editTitle") : t("addTitle")}
        toChanges={(values) => placeChanges({
          id, place, sortOrder: places.length, values, version: versionOf(id),
        })}
        validate={placeProblem}
        onClose={onClose}
        onDelete={place ? () => setConfirmDelete(true) : undefined}
      >
        {({ set, showErrors, values }) => {
          const problem = showErrors ? placeProblem(values) : null;
          const text = (key: "name" | "locality" | "address" | "notes" | "mapsUrl" | "googlePlaceId") => ({
            onChange: (value: string) => set(key, value), value: values[key],
          });

          return (
            <>
              <TextField error={problem === "nameRequired" ? t("nameRequired") : undefined} label={t("name")} {...text("name")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  label={t("kind")}
                  options={placeKindSchema.options.map((kind) => ({ label: t(`kinds.${kind}`), value: kind }))}
                  value={values.kind}
                  onChange={(value) => set("kind", value as PlaceValues["kind"])}
                />
                <TextField hint={t("localityHint")} label={t("locality")} {...text("locality")} />
              </div>
              {(values.kind === "restaurant" || values.kind === "cafe" || values.mealTypes.length > 0) && (
                <TextListField
                  addLabel={t("addMeal")}
                  label={t("mealTypes")}
                  placeholder={t("mealPlaceholder")}
                  values={values.mealTypes}
                  onChange={(mealTypes) => set("mealTypes", mealTypes)}
                />
              )}
              <TextField multiline hint={t("notesHint")} label={t("notes")} {...text("notes")} />
              <FieldGroup title={t("where")}>
                <TextField multiline label={t("address")} rows={2} {...text("address")} />
                <TextField
                  error={problem === "mapsLinkInvalid" ? t("mapsLinkInvalid") : undefined}
                  hint={t("mapsLinkHint")}
                  inputMode="url"
                  label={t("mapsLink")}
                  placeholder="https://"
                  {...text("mapsUrl")}
                />
                <TextField hint={t("googlePlaceIdHint")} label={t("googlePlaceId")} {...text("googlePlaceId")} />
                <LinksField
                  error={problem === "linkInvalid" ? t("linkInvalid") : undefined}
                  label={t("links")}
                  values={values.links}
                  onChange={(links) => set("links", links)}
                />
              </FieldGroup>
            </>
          );
        }}
      </RecordSheet>
      <DeleteRecordDialog
        confirmLabel={t("deleteConfirm")}
        description={t("deleteDescription")}
        entity="place"
        id={id}
        open={confirmDelete}
        title={t("deleteTitle")}
        onDeleted={onClose}
        onOpenChange={setConfirmDelete}
      />
    </>
  );
}

"use client";

import { useState } from "react";

import { useText } from "@/hooks/use-text";

import { newPlaceChanges } from "../../domain/edit/new-place";
import {
  privateDetailChanges, privateDetailValuesOf, privateDetailsFor, privateDetailsProblem
} from "../../domain/edit/private-details";
import { useTripContext } from "../shell/trip-context";

import { EditSheet } from "./edit-sheet";
import { PrivateDetailsField } from "./private-details-field";
import { useEditDraft } from "./use-edit-draft";
import { useRecordVersion, useSaveTripChanges } from "./use-save-trip-changes";

import type { NewPlace } from "../../domain/edit/new-place";
import type { PrivateDetailValues, PrivateTarget } from "../../domain/edit/private-details";
import type { TripChange } from "../../schema/trip-changes";
import type { TripSensitive } from "../../schema/trip-document";
import type { ReactNode } from "react";

type FormApi<T> = {
  values: T,
  set: <K extends keyof T>(key: K, value: T[K]) => void,
  /** Places created in this sheet; saved with it. */
  newPlaces: NewPlace[],
  addPlace: (place: NewPlace) => void,
  /** A save was attempted: fields show their problems from now on, not while first typing. */
  showErrors: boolean
};

type RecordSheetProps<T> = {
  /** Where the draft is kept (unique per record and form). */
  draftKey: string,
  title: string,
  description?: string,
  initial: T,
  /** The changes that save `values` (empty when nothing changed). */
  toChanges: (values: T) => TripChange[],
  /** A field error code to block saving, or null. */
  validate?: (values: T) => string | null,
  /** Saves at the trip's revision (renumbering, reorders); default checks record versions. */
  wholeTrip?: boolean | ((values: T) => boolean),
  onClose: () => void,
  onDelete?: () => void,
  /**
   * Whose private details the sheet also edits (a "Private details" block at
   * the end, saved with the record). Undefined leaves the block out; null is
   * the trip-wide details.
   */
  privateTarget?: PrivateTarget,
  children: (form: FormApi<T>) => ReactNode
};

/** The last currency used for a price, so a new one starts with it. */
function lastCurrency(details: readonly TripSensitive[]): string {
  const prices = details.filter((detail) => detail.category === "price");
  const last = prices.at(-1);

  return last?.category === "price" ? last.fields.currency : "";
}

/**
 * One record's edit sheet: the draft (kept across locking and reloads), the
 * changes it would save, Save with conflict and validation handling, and
 * places created on the way, saved first in the same change set. Rendered
 * only while open, so it always starts from the latest trip.
 */
export function RecordSheet<T>({
  children, description, draftKey, initial, onClose, onDelete, privateTarget, title, toChanges, validate, wholeTrip = false,
}: RecordSheetProps<T>) {
  const tEdit = useText("trips.edit");
  const { model } = useTripContext();
  const versionOf = useRecordVersion();
  const sensitive: readonly TripSensitive[] = "sensitive" in model.trip ? model.trip.sensitive : [];
  const withPrivate = privateTarget !== undefined;
  const initialPrivate = withPrivate ? privateDetailsFor(sensitive, privateTarget).map(privateDetailValuesOf) : [];
  const draft = useEditDraft(draftKey, { newPlaces: [] as NewPlace[], privateDetails: initialPrivate as PrivateDetailValues[], values: initial });
  const saver = useSaveTripChanges();
  const [tried, setTried] = useState(false);
  const { newPlaces, values } = draft.value;
  // Drafts saved before private details existed carry none.
  const privateDetails = draft.value.privateDetails ?? initialPrivate;
  const changes = [
    ...newPlaceChanges(newPlaces, model.trip.places.length),
    ...toChanges(values),
    // After the record, so a new record exists before its details point at it.
    ...(withPrivate ? privateDetailChanges({
      after: privateDetails, before: initialPrivate, target: privateTarget, versionOf,
    }) : []),
  ];
  const invalid = validate?.(values) ?? privateDetailsProblem(privateDetails);

  const save = async () => {
    setTried(true);

    if (invalid) {
      return;
    }

    if (await saver.save(changes, { wholeTrip: typeof wholeTrip === "function" ? wholeTrip(values) : wholeTrip })) {
      draft.clear();
      onClose();
    }
  };

  return (
    <EditSheet
      open
      description={description}
      error={saver.error}
      // The fields show their own problems; the top of the sheet says to look at them.
      formError={tried && invalid ? tEdit("checkFields") : saver.error?.kind === "invalid" ? tEdit("invalid") : null}
      // Dirty means the input differs from what the sheet opened with (or places were added),
      // not that tidying the record up would produce changes.
      isDirty={newPlaces.length > 0 || JSON.stringify(values) !== JSON.stringify(initial)
        || JSON.stringify(privateDetails) !== JSON.stringify(initialPrivate)}
      isSaving={saver.isSaving}
      restored={draft.restored}
      title={title}
      onClose={onClose}
      onDelete={onDelete}
      onDiscard={draft.discard}
      onReload={saver.reload}
      onSave={() => void save()}
    >
      {children({
        addPlace: (place) => draft.set((current) => ({ ...current, newPlaces: [...current.newPlaces, place] })),
        newPlaces,
        showErrors: tried,
        set: (key, value) => draft.set((current) => ({ ...current, values: { ...current.values, [key]: value } })),
        values,
      })}
      {withPrivate && (
        <PrivateDetailsField
          defaultCurrency={lastCurrency(sensitive)}
          showErrors={tried}
          values={privateDetails}
          onChange={(next) => draft.set((current) => ({ ...current, privateDetails: next }))}
        />
      )}
    </EditSheet>
  );
}

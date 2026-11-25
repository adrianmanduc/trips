"use client";

import { useEffect, useRef, useState } from "react";

import { useText } from "@/hooks/use-text";

import { newPlaceChanges } from "../../domain/edit/new-place";
import {
  privateDetailChanges, privateDetailValuesOf, privateDetailsFor, privateDetailsProblem
} from "../../domain/edit/private-details";
import { rebaseValue, rebaseValues } from "../../domain/edit/rebase";
import { useTripContext } from "../shell/trip-context";

import { EditSheet } from "./edit-sheet";
import { BlockedSaveContext } from "./fields";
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
  /** The sheet edits only private details (the trip-wide ones): they fill it, with no group heading. */
  privateOnly?: boolean,
  /** The record was asked for but is gone (deleted elsewhere): the sheet says so and saves nothing. */
  missing?: boolean,
  children: (form: FormApi<T>) => ReactNode
};

/** What the sheet keeps across locking and reloads: the input, and what it opened with (so a save sends only the edits). */
type Draft<T> = {
  values: T,
  base?: T,
  newPlaces: NewPlace[],
  privateDetails?: PrivateDetailValues[],
  basePrivate?: PrivateDetailValues[]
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
  children, description, draftKey, initial, missing = false, onClose, onDelete, privateOnly = false, privateTarget, title, toChanges, validate, wholeTrip = false,
}: RecordSheetProps<T>) {
  const tEdit = useText("trips.edit");
  const { model } = useTripContext();
  const versionOf = useRecordVersion();
  const sensitive: readonly TripSensitive[] = "sensitive" in model.trip ? model.trip.sensitive : [];
  const withPrivate = privateTarget !== undefined;
  const initialPrivate = withPrivate ? privateDetailsFor(sensitive, privateTarget).map(privateDetailValuesOf) : [];
  const draft = useEditDraft<Draft<T>>(draftKey, {
    base: initial, basePrivate: initialPrivate, newPlaces: [], privateDetails: initialPrivate, values: initial,
  });
  const saver = useSaveTripChanges();
  const [tried, setTried] = useState(false);
  // Bumped by each Save that stops on a problem, to bring the first one into view.
  const [blocked, setBlocked] = useState(0);
  const fieldsRef = useRef<HTMLDivElement>(null);

  // After a blocked Save (and once folded sections have opened on their errors), focus the
  // first field with a problem: on a phone it may be far above or below what's on screen.
  useEffect(() => {
    if (blocked > 0) {
      fieldsRef.current?.querySelector<HTMLElement>("[aria-invalid=\"true\"]")?.focus();
    }
  }, [blocked]);

  // A deleted record's draft (it may hold private details) is dropped, not kept for later.
  useEffect(() => {
    if (missing) {
      draft.clear();
    }
    // `draft.clear` is stable in effect: it only removes this key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing]);
  // The input on top of the latest record: fields this person changed keep their input; the
  // rest follow the trip as it is now (after a conflict, or a draft restored later). Drafts
  // from before bases were kept treat the latest record as their base.
  const values = rebaseValues(draft.value.base ?? initial, draft.value.values, initial);
  const privateDetails = rebaseValue(draft.value.basePrivate ?? initialPrivate, draft.value.privateDetails ?? initialPrivate, initialPrivate);
  // Places created here are saved only while something in the form still uses them.
  const usedValues = JSON.stringify(values);
  const newPlaces = draft.value.newPlaces.filter((place) => usedValues.includes(place.id));
  const changes = [
    ...newPlaceChanges(newPlaces, model.trip.places.length),
    ...toChanges(values),
    // After the record, so a new record exists before its details point at it.
    ...(withPrivate ? privateDetailChanges({
      after: privateDetails, before: initialPrivate, target: privateTarget, versionOf,
    }) : []),
  ];
  const invalid = validate?.(values) ?? privateDetailsProblem(privateDetails);
  // The fields show their own problems; the top of the sheet says to look at them.
  const formError = tried && invalid ? tEdit("checkFields") : saver.error?.kind === "invalid" ? tEdit("invalid") : null;
  // Dirty means the input differs from the record as it is now (or places were added),
  // not that tidying the record up would produce changes.
  const isDirty = !missing && (newPlaces.length > 0 || usedValues !== JSON.stringify(initial)
    || JSON.stringify(privateDetails) !== JSON.stringify(initialPrivate));

  const save = async () => {
    setTried(true);

    if (invalid || missing) {
      setBlocked((count) => count + 1);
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
      formError={formError}
      goneMessage={missing ? tEdit("gone") : null}
      isDirty={isDirty}
      isSaving={saver.isSaving}
      restored={draft.restored}
      title={title}
      onClose={onClose}
      onDelete={onDelete}
      onDiscard={draft.discard}
      onSave={() => void save()}
    >
      {/* `contents`: a handle for focusing problems, without a box of its own in the sheet's layout. */}
      <div ref={fieldsRef} className="contents">
        <BlockedSaveContext value={blocked}>
          {children({
            addPlace: (place) => draft.set((current) => ({ ...current, newPlaces: [...current.newPlaces, place] })),
            newPlaces: draft.value.newPlaces,
            showErrors: tried,
            set: (key, value) => draft.set((current) => ({ ...current, values: { ...current.values, [key]: value } })),
            values,
          })}
          {withPrivate && (
            <PrivateDetailsField
              defaultCurrency={lastCurrency(sensitive)}
              showErrors={tried}
              standalone={privateOnly}
              values={privateDetails}
              onChange={(next) => draft.set((current) => ({ ...current, privateDetails: next }))}
            />
          )}
        </BlockedSaveContext>
      </div>
    </EditSheet>
  );
}

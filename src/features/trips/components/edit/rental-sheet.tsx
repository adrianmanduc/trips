"use client";

import { useState } from "react";

import { useText } from "@/hooks/use-text";

import {
  rentalChanges, rentalProblem, rentalValuesOf
} from "../../domain/edit/guide-changes";
import { useTripContext } from "../shell/trip-context";

import { useDeleteRecord } from "./delete-record-dialog";
import {
  DateInputField, FieldGroup, LinksField, MoreDetails, SelectField, TextField, TimeInputField, filledCount
} from "./fields";
import { PlaceSelectField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useBookingStatusOptions } from "./use-edit-options";
import { useRecordVersion } from "./use-save-trip-changes";

import type { RentalProblem, RentalValues } from "../../domain/edit/guide-changes";
import type { TripCarRental } from "../../schema/trip-document";

type RentalEndKey = "pickUp" | "dropOff";

/**
 * Adds or edits a rental car: company and vehicle, when and where it's
 * collected and returned (these show on those days' timelines), notes,
 * links and the private booking details.
 */
export function RentalSheet({ onClose, rentalId }: { rentalId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.rental");
  const tEdit = useText("trips.edit");
  const { days, model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const statusOptions = useBookingStatusOptions();
  const [newId] = useState(() => crypto.randomUUID());
  const rentals = model.trip.carRentals as TripCarRental[];
  const rental = rentals.find((candidate) => candidate.id === rentalId) ?? null;
  const id = rental?.id ?? newId;
  const remove = useDeleteRecord("carRental", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });
  // A new rental spans the trip's dated days until changed.
  const dated = days.flatMap((day) => (day.date ? [day.date] : []));
  const initial = rentalValuesOf(rental, { dropOffDate: dated.at(-1), pickUpDate: dated[0] });

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.rental.${rental ? id : "new"}`}
        initial={initial}
        missing={rentalId !== null && !rental}
        privateTarget={{ id, type: "carRental" }}
        title={rental ? t("editTitle") : t("addTitle")}
        toChanges={(values) => rentalChanges({
          id, rental, sortOrder: rentals.length, values, version: versionOf(id),
        })}
        validate={rentalProblem}
        onClose={onClose}
        onDelete={rental ? remove.ask : undefined}
      >
        {({
          addPlace, newPlaces, set, showErrors, values,
        }) => {
          const problem = showErrors ? rentalProblem(values) : null;
          const errorFor = (code: RentalProblem) => (problem === code ? t(code) : undefined);
          const text = (key: keyof Omit<RentalValues, "links">) => ({ onChange: (value: string) => set(key, value), value: values[key] });

          const end = (which: RentalEndKey) => (
            <FieldGroup title={t(which)}>
              <div className="grid grid-cols-2 gap-3">
                <DateInputField
                  required
                  error={errorFor(which === "pickUp" ? "pickUpDateRequired" : "dropOffDateRequired") ?? (which === "dropOff" ? errorFor("dropOffBeforePickUp") : undefined)}
                  label={t("date")}
                  {...text(`${which}Date`)}
                />
                <TimeInputField label={t("time")} {...text(`${which}Time`)} />
              </div>
              <TextField hint={t("locationHint")} label={t("location")} {...text(`${which}Location`)} />
            </FieldGroup>
          );
          const placeFor = (which: RentalEndKey) => (
            <PlaceSelectField
              added={newPlaces}
              hint={t("placeHint")}
              label={t(`${which}Place`)}
              value={values[`${which}PlaceId`]}
              onAddPlace={addPlace}
              onChange={(value) => set(`${which}PlaceId`, value)}
            />
          );

          return (
            <>
              <TextField required error={errorFor("companyRequired")} label={t("company")} {...text("company")} />
              {end("pickUp")}
              {end("dropOff")}
              <MoreDetails
                filled={filledCount([
                  values.vehicle, values.pickUpPlaceId, values.dropOffPlaceId, values.notes, values.links.map((link) => link.url), values.status, values.reservationUrl,
                ])}
                hasError={problem === "linkInvalid" || problem === "reservationInvalid"}
              >
                <TextField hint={t("vehicleHint")} label={t("vehicle")} {...text("vehicle")} />
                {placeFor("pickUp")}
                {placeFor("dropOff")}
                <TextField multiline label={t("notes")} {...text("notes")} />
                <LinksField error={errorFor("linkInvalid")} hint={tEdit("linksShared")} label={t("links")} values={values.links} onChange={(links) => set("links", links)} />
                <FieldGroup title={t("booking")}>
                  <SelectField
                    hint={t("bookingHint")}
                    label={t("status")}
                    noneLabel={t("notSet")}
                    options={statusOptions}
                    value={values.status}
                    onChange={(value) => set("status", value)}
                  />
                  <TextField error={errorFor("reservationInvalid")} inputMode="url" label={t("reservationUrl")} placeholder="https://" {...text("reservationUrl")} />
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

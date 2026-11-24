"use client";

import { useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { addDays } from "@/utils/calendar-dates";

import {
  hotelChanges, hotelProblem, hotelValuesOf
} from "../../domain/edit/guide-changes";
import { nightsOfStay } from "../../domain/edit/new-hotel";
import { bookingStatusSchema } from "../../schema/trip-document";
import { useTripContext } from "../shell/trip-context";

import { DeleteRecordDialog } from "./delete-record-dialog";
import {
  DateInputField, FieldGroup, LinksField, SelectField, TextField
} from "./fields";
import { PlaceSelectField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useRecordVersion } from "./use-save-trip-changes";

import type { HotelValues } from "../../domain/edit/guide-changes";
import type { TripAccommodation, TripSection } from "../../schema/trip-document";

/** Booking status choices, labelled as the day and Hotels page show them. */
export function useBookingStatusOptions() {
  const tDay = useText("trips.trip.day");

  return bookingStatusSchema.options.map((status) => ({ label: tDay(`bookingStatus.${status}`), value: status }));
}

/**
 * Adds or edits a hotel with every detail: dates and check-in times, where it
 * is, what's included, and the private booking details. Its dates can also
 * set it as the hotel of each night of the stay.
 */
export function HotelSheet({ hotelId, onClose }: { hotelId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.hotel");
  const dates = useCalendarDates();
  const { days, model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const statusOptions = useBookingStatusOptions();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newId] = useState(() => crypto.randomUUID());
  const hotels = model.trip.accommodations as TripAccommodation[];
  const sections = model.trip.sections as TripSection[];
  const hotel = hotels.find((candidate) => candidate.id === hotelId) ?? null;
  const id = hotel?.id ?? newId;
  // A new stay usually starts where the last one ends (else on the trip's first day), for one night.
  const lastCheckOut = hotels.map((candidate) => candidate.checkOut ?? "").sort().at(-1) || undefined;
  const firstNight = lastCheckOut ?? days.find((day) => day.date)?.date ?? undefined;
  const initial = hotelValuesOf(hotel, { checkIn: firstNight, checkOut: firstNight ? addDays(firstNight, 1) : undefined });
  // The stay's nights that don't use this hotel yet.
  const nightsFor = (values: HotelValues) => nightsOfStay(sections, values.checkIn, values.checkOut).filter((night) => night.accommodationId !== id);

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.hotel.${hotel ? id : "new"}`}
        initial={initial}
        missing={hotelId !== null && !hotel}
        privateTarget={{ id, type: "accommodation" }}
        title={hotel ? t("editTitle") : t("addTitle")}
        toChanges={(values) => hotelChanges({
          hotel,
          id,
          nights: nightsFor(values).map((night) => ({ id: night.id, version: versionOf(night.id) })),
          sortOrder: hotels.length,
          values,
          version: versionOf(id),
        })}
        validate={hotelProblem}
        onClose={onClose}
        onDelete={hotel ? () => setConfirmDelete(true) : undefined}
      >
        {({
          addPlace, newPlaces, set, showErrors, values,
        }) => {
          const problem = showErrors ? hotelProblem(values) : null;
          const nights = nightsFor(values);
          const text = (key: keyof Omit<HotelValues, "links" | "assignNights">) => ({ onChange: (value: string) => set(key, value), value: values[key] });

          return (
            <>
              <TextField error={problem === "nameRequired" ? t("nameRequired") : undefined} label={t("name")} {...text("name")} />
              <TextField hint={t("areaHint")} label={t("area")} {...text("area")} />
              <FieldGroup title={t("stay")}>
                <div className="grid grid-cols-2 gap-3">
                  <DateInputField label={t("checkIn")} {...text("checkIn")} />
                  <DateInputField
                    error={problem === "checkOutBeforeCheckIn" ? t("checkOutBeforeCheckIn") : undefined}
                    label={t("checkOut")}
                    {...text("checkOut")}
                  />
                  <TextField hint={t("checkInWindowHint")} label={t("checkInWindow")} {...text("checkInWindow")} />
                  <TextField hint={t("checkOutWindowHint")} label={t("checkOutWindow")} {...text("checkOutWindow")} />
                </div>
                {nights.length > 0 && (
                  <Checkbox
                    checked={values.assignNights}
                    description={nights.map((night) => (night.date ? dates.day(night.date) : "")).filter(Boolean).join(", ")}
                    label={t("assignNights", { count: nights.length })}
                    onCheckedChange={(checked) => set("assignNights", Boolean(checked))}
                  />
                )}
              </FieldGroup>
              <FieldGroup title={t("where")}>
                <TextField multiline label={t("address")} rows={2} {...text("address")} />
                <PlaceSelectField
                  added={newPlaces}
                  hint={t("placeHint")}
                  label={t("place")}
                  newPlaceKind="lodging"
                  value={values.placeId}
                  onAddPlace={addPlace}
                  onChange={(value) => set("placeId", value)}
                />
                <LinksField
                  error={problem === "linkInvalid" ? t("linkInvalid") : undefined}
                  label={t("links")}
                  values={values.links}
                  onChange={(links) => set("links", links)}
                />
              </FieldGroup>
              <FieldGroup title={t("included")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label={t("breakfast")} {...text("breakfast")} />
                  <TextField label={t("kitchen")} {...text("kitchen")} />
                </div>
                <TextField multiline label={t("parking")} rows={2} {...text("parking")} />
                <TextField multiline label={t("facilities")} rows={2} {...text("facilities")} />
              </FieldGroup>
              <FieldGroup title={t("booking")}>
                <p className="-mt-2 text-sm text-muted-foreground">{t("bookingHint")}</p>
                <SelectField
                  label={t("status")}
                  noneLabel={t("notSet")}
                  options={statusOptions}
                  value={values.status}
                  onChange={(value) => set("status", value)}
                />
                <TextField label={t("statusNote")} {...text("statusNote")} />
                <DateInputField label={t("freeCancellationUntil")} {...text("freeCancellationUntil")} />
                <TextField
                  error={problem === "reservationInvalid" ? t("reservationInvalid") : undefined}
                  inputMode="url"
                  label={t("reservationUrl")}
                  placeholder="https://"
                  {...text("reservationUrl")}
                />
                <TextField multiline label={t("note")} {...text("note")} />
              </FieldGroup>
            </>
          );
        }}
      </RecordSheet>
      <DeleteRecordDialog
        confirmLabel={t("deleteConfirm")}
        description={t("deleteDescription")}
        entity="accommodation"
        id={id}
        open={confirmDelete}
        title={t("deleteTitle")}
        onDeleted={onClose}
        onOpenChange={setConfirmDelete}
      />
    </>
  );
}

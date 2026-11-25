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
import { useMemberTrip } from "../shell/trip-context";

import { useDeleteRecord } from "./delete-record-dialog";
import {
  DateInputField, FieldGroup, LinksField, MoreDetails, SelectField, TextField, filledCount
} from "./fields";
import { PlaceSelectField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useBookingStatusOptions } from "./use-edit-options";
import { useRecordVersion } from "./use-save-trip-changes";

import type { HotelValues } from "../../domain/edit/guide-changes";
import type { TripAccommodation } from "../../schema/trip-document";

/**
 * Adds or edits a hotel: its name, dates, address and booking status up
 * front; check-in times, area, place, links, what's included and the rest of
 * the booking under More details; private details last. Its dates can also
 * set it as the hotel of each night of the stay.
 */
export function HotelSheet({ hotelId, onClose }: { hotelId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.hotel");
  const tEdit = useText("trips.edit");
  const dates = useCalendarDates();
  const { days, model, tripId } = useMemberTrip();
  const versionOf = useRecordVersion();
  const statusOptions = useBookingStatusOptions();
  const [newId] = useState(() => crypto.randomUUID());
  const hotels = model.trip.accommodations as TripAccommodation[];
  const { sections } = model.trip;
  const hotel = hotels.find((candidate) => candidate.id === hotelId) ?? null;
  const id = hotel?.id ?? newId;
  const remove = useDeleteRecord("accommodation", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });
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
        onDelete={hotel ? remove.ask : undefined}
      >
        {({
          addPlace, newPlaces, set, showErrors, values,
        }) => {
          const problem = showErrors ? hotelProblem(values) : null;
          const nights = nightsFor(values);
          const text = (key: keyof Omit<HotelValues, "links" | "assignNights">) => ({ onChange: (value: string) => set(key, value), value: values[key] });

          return (
            <>
              <TextField required error={problem === "nameRequired" ? t("nameRequired") : undefined} label={t("name")} {...text("name")} />
              <div className="grid grid-cols-2 gap-3">
                <DateInputField label={t("checkIn")} {...text("checkIn")} />
                <DateInputField
                  error={problem === "checkOutBeforeCheckIn" ? t("checkOutBeforeCheckIn") : undefined}
                  label={t("checkOut")}
                  {...text("checkOut")}
                />
              </div>
              {nights.length > 0 && (
                <Checkbox
                  checked={values.assignNights}
                  description={nights.map((night) => (night.date ? dates.day(night.date) : "")).filter(Boolean).join(", ")}
                  label={t("assignNights", { count: nights.length })}
                  onCheckedChange={(checked) => set("assignNights", Boolean(checked))}
                />
              )}
              <TextField multiline label={t("address")} rows={2} {...text("address")} />
              <SelectField
                hint={t("bookingHint")}
                label={t("status")}
                noneLabel={t("notSet")}
                options={statusOptions}
                value={values.status}
                onChange={(value) => set("status", value)}
              />
              <MoreDetails
                filled={filledCount([
                  values.area, values.checkInWindow, values.checkOutWindow, values.placeId, values.links.map((link) => link.url), values.breakfast, values.kitchen,
                  values.parking, values.facilities, values.statusNote, values.freeCancellationUntil, values.reservationUrl, values.note,
                ])}
                hasError={problem === "linkInvalid" || problem === "reservationInvalid"}
              >
                <TextField hint={t("areaHint")} label={t("area")} {...text("area")} />
                <div className="grid grid-cols-2 gap-3">
                  <TextField hint={t("checkInWindowHint")} label={t("checkInWindow")} {...text("checkInWindow")} />
                  <TextField hint={t("checkOutWindowHint")} label={t("checkOutWindow")} {...text("checkOutWindow")} />
                </div>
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
                  hint={tEdit("linksShared")}
                  label={t("links")}
                  values={values.links}
                  onChange={(links) => set("links", links)}
                />
                <FieldGroup title={t("included")}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label={t("breakfast")} {...text("breakfast")} />
                    <TextField label={t("kitchen")} {...text("kitchen")} />
                  </div>
                  <TextField multiline label={t("parking")} rows={2} {...text("parking")} />
                  <TextField multiline label={t("facilities")} rows={2} {...text("facilities")} />
                </FieldGroup>
                <FieldGroup title={t("booking")}>
                  {/* These sit next to Links, which Highlights do show: say which side they are on. */}
                  <p className="-mt-2 text-sm text-muted-foreground">{t("bookingHint")}</p>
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
              </MoreDetails>
            </>
          );
        }}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

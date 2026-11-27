"use client";

import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { FormField } from "@/components/common/form-field";
import { TimeZonePicker } from "@/components/common/time-zone-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { detailsWith } from "../../domain/edit/day-changes";
import { diffFields } from "../../domain/edit/diff-fields";
import {
  newHotelChanges, newHotelDraft, newHotelProblem, nightsOfStay
} from "../../domain/edit/new-hotel";
import { useMemberTrip, useTripContext } from "../shell/trip-context";

import { IdeasSheet, PlanBSheet, WalksSheet, WeatherSheet } from "./day-detail-sheets";
import { useDeleteRecord } from "./delete-record-dialog";
import {
  DateInputField, FieldGroup, SelectField, TextField
} from "./fields";
import { PlaceSelectField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useDaySave } from "./use-day-save";
import { useRecordVersion } from "./use-save-trip-changes";

import type { DaySheetProps } from "./use-day-save";
import type { NewHotel } from "../../domain/edit/new-hotel";

/** What can be edited on a day, each in its own sheet. */
export type DaySheetKind = "overview" | "night" | "getting-around" | "ideas" | "plan-b" | "walks" | "weather";

const PACES = ["relaxed", "moderate", "busy", "travel_day", "flexible"] as const;
const OVERNIGHT_KINDS = ["place", "in_transit", "none"] as const;

/** The basics of a hotel created from a day; the full details live on the Hotels page. */
function NewHotelFields({
  hotel, onCancel, onChange, otherNights, showErrors,
}: {
  hotel: NewHotel,
  onChange: (hotel: NewHotel) => void,
  onCancel: () => void,
  otherNights: { id: string, date?: string }[],
  showErrors: boolean
}) {
  const t = useText("trips.edit.day");
  const dates = useCalendarDates();
  const problem = showErrors ? newHotelProblem(hotel) : null;
  const set = (patch: Partial<NewHotel>) => onChange({ ...hotel, ...patch });

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-background/60 p-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold">{t("newHotel")}</span>
        <Button
          className="ms-auto"
          color="secondary"
          size="sm"
          type="button"
          variant="ghost"
          onClick={onCancel}
        >
          {t("cancelNewHotel")}
        </Button>
      </div>
      <TextField required error={problem === "required" ? t("hotelNameRequired") : undefined} label={t("hotelName")} value={hotel.name} onChange={(name) => set({ name })} />
      <TextField hint={t("hotelAreaHint")} label={t("hotelArea")} value={hotel.area} onChange={(area) => set({ area })} />
      <div className="grid grid-cols-2 gap-3">
        <DateInputField label={t("checkIn")} value={hotel.checkIn} onChange={(checkIn) => set({ checkIn })} />
        <DateInputField
          error={problem === "checkOutBeforeCheckIn" ? t("checkOutBeforeCheckIn") : undefined}
          label={t("checkOut")}
          value={hotel.checkOut}
          onChange={(checkOut) => set({ checkOut })}
        />
      </div>
      {otherNights.length > 0 && (
        <Checkbox
          checked={hotel.coverStay}
          description={otherNights.map((night) => (night.date ? dates.day(night.date) : "")).filter(Boolean).join(", ")}
          label={t("coverStay", { count: otherNights.length })}
          onCheckedChange={(coverStay) => set({ coverStay: Boolean(coverStay) })}
        />
      )}
      <p className="text-sm text-muted-foreground">{t("newHotelLater")}</p>
    </div>
  );
}

/**
 * The day's title, description, theme and rhythm (tonight's hotel has its own
 * sheet). An undated day can be deleted here; dated days come and go with the
 * trip's dates.
 */
function OverviewSheet({ onClose, section }: DaySheetProps) {
  const t = useText("trips.edit.day");
  const tDay = useText("trips.trip.day");
  const router = useRouter();
  const { layout, model, tripId } = useTripContext();
  const update = useDaySave(section);
  const tripZone = model.trip.timeZone;
  const remove = useDeleteRecord("section", section.id, () => {
    onClose();
    router.push(routes.tripPage(tripId, layout));
  }, { confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle") });
  const initial = {
    pace: section.pace ?? "",
    rhythmNote: section.rhythmNote ?? "",
    start: section.start ?? "",
    summary: section.summary ?? "",
    themeTag: section.themeTag ?? "",
    // Empty: the day keeps the trip's time zone.
    timeZone: section.timeZone ?? "",
    title: section.title,
    travel: section.travel ?? "",
  };

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.day.${section.id}.overview`}
        initial={initial}
        privateTarget={{ id: section.id, type: "section" }}
        title={t("overviewTitle")}
        toChanges={(values) => update(diffFields(initial, values))}
        validate={(values) => (values.title.trim() ? null : "required")}
        onClose={onClose}
        onDelete={section.date ? undefined : remove.ask}
      >
        {({ set, showErrors, values }) => (
          <>
            <TextField
              required
              error={showErrors && !values.title.trim() ? t("titleRequired") : undefined}
              label={t("title")}
              value={values.title}
              onChange={(value) => set("title", value)}
            />
            <TextField multiline hint={t("summaryHint")} label={t("summary")} value={values.summary} onChange={(value) => set("summary", value)} />
            <TextField hint={t("themeHint")} label={t("theme")} maxLength={60} value={values.themeTag} onChange={(value) => set("themeTag", value)} />
            <FieldGroup title={t("rhythm")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField hint={t("startHint")} label={tDay("rhythm.start")} value={values.start} onChange={(value) => set("start", value)} />
                <TextField hint={t("travelHint")} label={tDay("rhythm.travel")} value={values.travel} onChange={(value) => set("travel", value)} />
              </div>
              <SelectField
                label={tDay("rhythm.pace")}
                noneLabel={t("notSet")}
                options={PACES.map((pace) => ({ label: tDay(`pace.${pace}`), value: pace }))}
                value={values.pace}
                onChange={(value) => set("pace", value)}
              />
              <TextField multiline label={t("rhythmNote")} rows={2} value={values.rhythmNote} onChange={(value) => set("rhythmNote", value)} />
            </FieldGroup>
            {section.date && (
              <FormField hint={t("timeZoneHint", { tripZone })} label={t("timeZone")}>
                {(control) => (
                  <TimeZonePicker
                    {...control}
                    value={values.timeZone || tripZone}
                    onChange={(zone) => set("timeZone", zone === tripZone ? "" : zone)}
                  />
                )}
              </FormField>
            )}
          </>
        )}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

/**
 * Where the night is spent: tonight's hotel (an existing one, or a new one
 * created here and optionally used for the stay's other nights), or, with no
 * hotel, an overnight kind and place ("In transit", "On the plane").
 */
function NightSheet({ onClose, section }: DaySheetProps) {
  const t = useText("trips.edit.day");
  const { model, tripId } = useMemberTrip();
  const versionOf = useRecordVersion();
  const update = useDaySave(section);
  const { sections } = model.trip;
  const base = {
    accommodationId: section.accommodationId ?? "",
    overnightKind: section.overnight?.kind ?? "",
    overnightLabel: section.overnight?.label ?? "",
  };
  const initial = { ...base, newHotel: null as NewHotel | null };
  const otherNightsOf = (hotel: NewHotel) => nightsOfStay(sections, hotel.checkIn, hotel.checkOut).filter((day) => day.id !== section.id);

  return (
    <RecordSheet
      draftKey={`${tripId}.day.${section.id}.night`}
      initial={initial}
      title={t("nightTitle")}
      toChanges={({ newHotel, ...values }) => [
        ...(newHotel
          ? newHotelChanges(newHotel, {
            existingCount: model.trip.accommodations.length,
            otherNights: otherNightsOf(newHotel).map((day) => ({ id: day.id, version: versionOf(day.id) })),
          })
          : []),
        ...update(diffFields(base, {
          ...values, overnightKind: values.overnightKind || (values.overnightLabel.trim() ? "place" : ""),
        })),
      ]}
      validate={(values) => (values.newHotel && newHotelProblem(values.newHotel)) || null}
      onClose={onClose}
    >
      {({ set, showErrors, values }) => (
        <>
          {values.newHotel
            ? (
              <NewHotelFields
                hotel={values.newHotel}
                otherNights={otherNightsOf(values.newHotel)}
                showErrors={showErrors}
                onCancel={() => {
                  set("newHotel", null);
                  set("accommodationId", base.accommodationId);
                }}
                onChange={(hotel) => set("newHotel", hotel)}
              />
            )
            : (
              <div className="flex flex-col gap-2">
                <SelectField
                  hint={t("hotelHint")}
                  label={t("hotel")}
                  noneLabel={t("noHotel")}
                  options={model.trip.accommodations.map((hotel) => ({ label: hotel.name, value: hotel.id }))}
                  value={values.accommodationId}
                  onChange={(value) => set("accommodationId", value)}
                />
                <Button
                  className="self-start"
                  color="secondary"
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    const hotel = newHotelDraft(section.date);
                    set("newHotel", hotel);
                    set("accommodationId", hotel.id);
                  }}
                >
                  <PlusIcon aria-hidden="true" />
                  {t("newHotel")}
                </Button>
              </div>
            )}
          {/* Without a hotel, say where the night is spent instead. */}
          {!values.accommodationId && !values.newHotel && (
            <FieldGroup title={t("noHotelNight")}>
              <SelectField
                label={t("overnight")}
                noneLabel={t("notSet")}
                options={OVERNIGHT_KINDS.map((kind) => ({ label: t(`overnightKind.${kind}`), value: kind }))}
                value={values.overnightKind}
                onChange={(value) => set("overnightKind", value)}
              />
              <TextField hint={t("overnightLabelHint")} label={t("overnightLabel")} value={values.overnightLabel} onChange={(value) => set("overnightLabel", value)} />
            </FieldGroup>
          )}
        </>
      )}
    </RecordSheet>
  );
}

/** The day's drive (rental car trips) and parking. */
function GettingAroundSheet({ onClose, section }: DaySheetProps) {
  const t = useText("trips.edit.day");
  const { model, tripId } = useTripContext();
  const update = useDaySave(section);
  const initial = {
    drivingPlanId: section.drivingPlanId ?? "",
    parking: section.details.parking ?? "",
    parkingPlaceId: section.parkingPlaceId ?? "",
  };

  return (
    <RecordSheet
      draftKey={`${tripId}.day.${section.id}.getting-around`}
      initial={initial}
      title={t("gettingAroundTitle")}
      toChanges={(values) => {
        const { parking, ...links } = diffFields(initial, values);

        return update({
          ...links,
          ...(parking === undefined ? {} : { details: detailsWith(section.details, { parking: values.parking }) }),
        });
      }}
      onClose={onClose}
    >
      {({ addPlace, newPlaces, set, values }) => (
        <>
          {model.trip.rentsCar && (
            <SelectField
              hint={t("driveHint")}
              label={t("drive")}
              noneLabel={t("noDrive")}
              options={model.trip.drivingPlans.map((plan) => ({ label: plan.title, value: plan.id }))}
              value={values.drivingPlanId}
              onChange={(value) => set("drivingPlanId", value)}
            />
          )}
          <TextField multiline hint={t("parkingHint")} label={t("parking")} value={values.parking} onChange={(value) => set("parking", value)} />
          <PlaceSelectField
            added={newPlaces}
            label={t("parkingPlace")}
            newPlaceKind="parking"
            value={values.parkingPlaceId}
            onAddPlace={addPlace}
            onChange={(value) => set("parkingPlaceId", value)}
          />
        </>
      )}
    </RecordSheet>
  );
}

/** The edit sheet for one part of a day. */
export function DaySheet({ kind, onClose, sectionId }: { kind: DaySheetKind, sectionId: string, onClose: () => void }) {
  const { model } = useMemberTrip();
  const section = model.trip.sections.find((candidate) => candidate.id === sectionId);

  if (!section) {
    return null;
  }

  switch (kind) {
    case "overview":
      return <OverviewSheet section={section} onClose={onClose} />;
    case "night":
      return <NightSheet section={section} onClose={onClose} />;
    case "getting-around":
      return <GettingAroundSheet section={section} onClose={onClose} />;
    case "weather":
      return <WeatherSheet section={section} onClose={onClose} />;
    case "ideas":
      return <IdeasSheet section={section} onClose={onClose} />;
    case "plan-b":
      return <PlanBSheet section={section} onClose={onClose} />;
    case "walks":
      return <WalksSheet section={section} onClose={onClose} />;
    default:
      return null;
  }
}

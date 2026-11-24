"use client";

import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { detailsWith, sectionUpdate, weatherPlaceChanges } from "../../domain/edit/day-changes";
import { diffFields } from "../../domain/edit/diff-fields";
import {
  newHotelChanges, newHotelDraft, newHotelProblem, nightsOfStay
} from "../../domain/edit/new-hotel";
import { isHttpUrl } from "../../domain/edit/record-changes";
import { TRIP_DOCUMENT_LIMITS } from "../../schema/limits";
import { useTripContext } from "../shell/trip-context";

import { useDeleteRecord } from "./delete-record-dialog";
import {
  DateInputField, FieldGroup, RowControls, SelectField, TextField, TextListField, moveInList
} from "./fields";
import { PlaceListField, PlaceSelectField } from "./place-fields";
import { RecordSheet } from "./record-sheet";
import { useRecordVersion } from "./use-save-trip-changes";

import type { NewHotel } from "../../domain/edit/new-hotel";
import type { DayDetails, TripSection } from "../../schema/trip-document";

/** What can be edited on a day, each in its own sheet. */
export type DaySheetKind = "overview" | "night" | "getting-around" | "ideas" | "plan-b" | "walks" | "weather";

type SheetProps = { section: TripSection, onClose: () => void };

const PACES = ["relaxed", "moderate", "busy", "travel_day", "flexible"] as const;
const OVERNIGHT_KINDS = ["place", "in_transit", "none"] as const;

function useDaySave(section: TripSection) {
  const versionOf = useRecordVersion();

  return (fields: Record<string, unknown>) => sectionUpdate(section.id, fields, versionOf(section.id));
}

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
      <TextField error={problem === "required" ? t("hotelNameRequired") : undefined} label={t("hotelName")} value={hotel.name} onChange={(name) => set({ name })} />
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
function OverviewSheet({ onClose, section }: SheetProps) {
  const t = useText("trips.edit.day");
  const tDay = useText("trips.trip.day");
  const router = useRouter();
  const { layout, tripId } = useTripContext();
  const update = useDaySave(section);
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
function NightSheet({ onClose, section }: SheetProps) {
  const t = useText("trips.edit.day");
  const { model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const update = useDaySave(section);
  const sections = model.trip.sections as TripSection[];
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
function GettingAroundSheet({ onClose, section }: SheetProps) {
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

function DetailsSheet<K extends keyof DayDetails>({
  children, detail, onClose, section, title, validate,
}: SheetProps & {
  detail: K,
  title: string,
  validate?: (value: DayDetails[K]) => string | null,
  children: (value: DayDetails[K], set: (value: DayDetails[K]) => void, showErrors: boolean) => React.ReactNode
}) {
  const { tripId } = useTripContext();
  const update = useDaySave(section);
  const initial = { value: section.details[detail] };

  return (
    <RecordSheet
      draftKey={`${tripId}.day.${section.id}.${String(detail)}`}
      initial={initial}
      title={title}
      toChanges={(values) => {
        const details = detailsWith(section.details, { [detail]: values.value } as Partial<DayDetails>);

        return JSON.stringify(details) === JSON.stringify(detailsWith(section.details, {})) ? [] : update({ details });
      }}
      validate={validate ? (values) => validate(values.value) : undefined}
      onClose={onClose}
    >
      {({ set, showErrors, values }) => children(values.value, (value) => set("value", value), showErrors)}
    </RecordSheet>
  );
}

type Walk = NonNullable<DayDetails["walks"]>[number];

/** Each walk as a small card of fields, reorderable. */
/** A walk whose link isn't an http(s) address blocks the save. */
function walksProblem(walks: Walk[] | undefined): "linkInvalid" | null {
  return (walks ?? []).some((walk) => walk.link?.trim() && !isHttpUrl(walk.link)) ? "linkInvalid" : null;
}

function WalksEditor({ onChange, showErrors, walks }: { walks: Walk[], onChange: (walks: Walk[]) => void, showErrors: boolean }) {
  const t = useText("trips.edit.day");
  const tWalk = useText("trips.trip.day.walk");
  const tPlace = useText("trips.edit.place");
  const setWalk = (index: number, patch: Partial<Walk>) => onChange(walks.map((walk, at) => (at === index ? { ...walk, ...patch } : walk)));

  return (
    <div className="flex flex-col gap-4">
      {walks.map((walk, index) => (
        <div key={index} className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{walk.name || t("newWalk")}</span>
            <RowControls
              index={index}
              label={walk.name || t("newWalk")}
              length={walks.length}
              onMove={(from, to) => onChange(moveInList(walks, from, to))}
              onRemove={() => onChange(walks.filter((_, at) => at !== index))}
            />
          </div>
          <TextField label={t("walkName")} value={walk.name} onChange={(value) => setWalk(index, { name: value })} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label={tWalk("grade")} value={walk.grade ?? ""} onChange={(value) => setWalk(index, { grade: value })} />
            <TextField label={tWalk("distance")} value={walk.distance ?? ""} onChange={(value) => setWalk(index, { distance: value })} />
            <TextField label={tWalk("duration")} value={walk.duration ?? ""} onChange={(value) => setWalk(index, { duration: value })} />
            <TextField label={tWalk("terrain")} value={walk.terrain ?? ""} onChange={(value) => setWalk(index, { terrain: value })} />
          </div>
          <TextField multiline label={t("walkNotes")} rows={2} value={walk.notes ?? ""} onChange={(value) => setWalk(index, { notes: value })} />
          <TextField
            error={showErrors && walk.link?.trim() && !isHttpUrl(walk.link) ? t("walkLinkInvalid") : undefined}
            inputMode="url"
            label={t("walkLink")}
            placeholder="https://"
            value={walk.link ?? ""}
            onChange={(value) => setWalk(index, { link: value })}
          />
        </div>
      ))}
      {walks.length < TRIP_DOCUMENT_LIMITS.walks
        ? (
          <Button className="self-start" color="secondary" type="button" variant="outline" onClick={() => onChange([...walks, { name: "" }])}>
            <PlusIcon aria-hidden="true" />
            {t("addWalk")}
          </Button>
        )
        : <p className="text-sm text-muted-foreground">{tPlace("max", { max: TRIP_DOCUMENT_LIMITS.walks })}</p>}
    </div>
  );
}

/** The day's forecast note and its weather places (up to 10, in order). */
function WeatherSheet({ onClose, section }: SheetProps) {
  const t = useText("trips.edit.day");
  const { tripId } = useTripContext();
  const update = useDaySave(section);
  const initial = {
    forecastText: section.details.weather?.forecastText ?? "",
    weatherPlaceIds: section.weatherPlaceIds,
  };

  return (
    <RecordSheet
      draftKey={`${tripId}.day.${section.id}.weather`}
      initial={initial}
      title={t("weatherTitle")}
      toChanges={(values) => {
        const details = detailsWith(section.details, {
          weather: { ...section.details.weather, forecastText: values.forecastText },
        });

        return [
          ...(JSON.stringify(details) === JSON.stringify(detailsWith(section.details, {})) ? [] : update({ details })),
          ...weatherPlaceChanges(section.id, section.weatherPlaceIds, values.weatherPlaceIds),
        ];
      }}
      onClose={onClose}
    >
      {({ addPlace, newPlaces, set, values }) => (
        <>
          <TextField
            multiline
            hint={t("forecastHint")}
            label={t("forecast")}
            rows={2}
            value={values.forecastText}
            onChange={(value) => set("forecastText", value)}
          />
          <PlaceListField
            added={newPlaces}
            hint={t("weatherPlacesHint")}
            label={t("weatherPlaces")}
            max={TRIP_DOCUMENT_LIMITS.weatherPlacesPerSection}
            newPlaceKind="weather"
            values={values.weatherPlaceIds}
            onAddPlace={addPlace}
            onChange={(ids) => set("weatherPlaceIds", ids)}
          />
        </>
      )}
    </RecordSheet>
  );
}

/** The edit sheet for one part of a day. */
export function DaySheet({ kind, onClose, sectionId }: { kind: DaySheetKind, sectionId: string, onClose: () => void }) {
  const t = useText("trips.edit.day");
  const { model } = useTripContext();
  const section = (model.trip.sections as TripSection[]).find((candidate) => candidate.id === sectionId);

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
      return (
        <DetailsSheet detail="optionalIdeas" section={section} title={t("ideasTitle")} onClose={onClose}>
          {(ideas, set) => <TextListField addLabel={t("addIdea")} label={t("ideas")} max={TRIP_DOCUMENT_LIMITS.optionalIdeas} values={ideas ?? []} onChange={set} />}
        </DetailsSheet>
      );
    case "plan-b":
      return (
        <DetailsSheet
          detail="planB"
          section={section}
          title={t("planBTitle")}
          validate={(planB) => (planB?.trigger?.trim() && !planB.text.trim() ? "planBTextRequired" : null)}
          onClose={onClose}
        >
          {(planB, set, showErrors) => (
            <>
              <TextField
                hint={t("planBTriggerHint")}
                label={t("planBTrigger")}
                value={planB?.trigger ?? ""}
                onChange={(trigger) => set({ text: planB?.text ?? "", trigger })}
              />
              <TextField
                multiline
                error={showErrors && planB?.trigger?.trim() && !planB.text.trim() ? t("planBTextRequired") : undefined}
                label={t("planBText")}
                value={planB?.text ?? ""}
                onChange={(text) => set({ ...planB, text })}
              />
            </>
          )}
        </DetailsSheet>
      );
    case "walks":
      return (
        <DetailsSheet detail="walks" section={section} title={t("walksTitle")} validate={walksProblem} onClose={onClose}>
          {(walks, set, showErrors) => <WalksEditor showErrors={showErrors} walks={walks ?? []} onChange={set} />}
        </DetailsSheet>
      );
    default:
      return null;
  }
}

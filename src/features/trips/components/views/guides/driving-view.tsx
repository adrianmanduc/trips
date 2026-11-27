"use client";

import {
  CarFrontIcon, CopyIcon, KeyRoundIcon, NavigationIcon, ParkingSquareIcon
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useCopy } from "@/hooks/use-copy";
import { useText } from "@/hooks/use-text";

import { directionsLink, groupDrivesByRental } from "../../../domain/driving-guide";
import { mapsLinkFor } from "../../../domain/maps-url";
import { DriveSheet } from "../../edit/drive-sheet";
import { RentalSheet } from "../../edit/rental-sheet";
import { useCanEdit, useTripContext } from "../../shell/trip-context";
import {
  Chip, DaySection, ExternalLink, Facts, InsetPanel
} from "../day/day-parts";
import { BOOKING_CHIP } from "../day/day-stay";
import { DayBadge } from "../day-badge";
import { PrivateDetails } from "../private-details";

import { GuideWithMap } from "./guide-map";
import {
  GuideAddButton, GuideEditButton, GuideEmpty, GuidePage, useScrollToHash
} from "./guide-page";

import type { DrivingGroup } from "../../../domain/driving-guide";
import type { TripView } from "../../../domain/trip-days";

type Rental = TripView["carRentals"][number];
type Plan = TripView["drivingPlans"][number];

/** One end of a rental: when and where the car is collected or returned. */
function RentalEnd({ end, label }: { label: string, end: Rental["pickUp"] }) {
  const t = useText("trips.trip.guides.driving");
  const dates = useCalendarDates();
  const { model } = useTripContext();
  const place = end.placeId ? model.trip.places.find((candidate) => candidate.id === end.placeId) : undefined;
  const where = end.location ?? place?.name;

  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-border bg-background/60 px-3 py-2.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium tabular-nums">{[dates.day(end.date), end.time].filter(Boolean).join(" · ")}</span>
      {where && <span className="text-sm wrap-anywhere">{where}</span>}
      {where && (
        <ExternalLink
          className="self-start"
          href={mapsLinkFor({ googlePlaceId: place?.googlePlaceId, mapsUrl: place?.mapsUrl, query: place?.address ?? where })}
        >
          {t("seeLocation")}
        </ExternalLink>
      )}
    </div>
  );
}

/** A rental car: company and vehicle, status, pick-up and drop-off, notes and links (private ones only in the complete trip). */
function RentalCard({ onEdit, rental }: { rental: Rental, onEdit?: () => void }) {
  const t = useText("trips.trip.guides.driving");
  const tEdit = useText("trips.edit.guides");
  const tDay = useText("trips.trip.day");
  const status = "status" in rental ? rental.status : undefined;
  const notes = "notes" in rental ? rental.notes : undefined;
  const reservationUrl = "reservationUrl" in rental ? rental.reservationUrl : undefined;

  return (
    <section
      aria-label={rental.company}
      className="flex scroll-mt-24 flex-col gap-4 rounded-2xl border border-border bg-linear-to-br from-brand-subtle to-card to-70% px-4 py-5 shadow-xs sm:px-5"
      id={`rental-${rental.id}`}
    >
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-card text-brand-text ring-1 ring-border">
          <KeyRoundIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="text-sm text-muted-foreground">{t("rental")}</span>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-lg font-semibold tracking-tight wrap-anywhere">{rental.company}</h2>
            {status && <Chip className={BOOKING_CHIP[status]}>{tDay(`bookingStatus.${status}`)}</Chip>}
          </div>
          {rental.vehicle && <span className="text-sm wrap-anywhere text-foreground/80">{rental.vehicle}</span>}
        </div>
        {onEdit && <GuideEditButton className="ms-auto -me-2 -mt-1" label={tEdit("editRental", { name: rental.company })} onClick={onEdit} />}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <RentalEnd end={rental.pickUp} label={t("pickUp")} />
        <RentalEnd end={rental.dropOff} label={t("dropOff")} />
      </div>
      {notes && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere text-muted-foreground">{notes}</p>}
      <PrivateDetails target={{ id: rental.id, type: "carRental" }} />
      {(rental.links.length > 0 || reservationUrl) && (
        <div className="flex flex-wrap gap-x-4">
          {rental.links.map((link) => <ExternalLink key={link.url} href={link.url}>{link.label || tDay("link")}</ExternalLink>)}
          {reservationUrl && <ExternalLink href={reservationUrl}>{tDay("reservation")}</ExternalLink>}
        </div>
      )}
    </section>
  );
}

/** A drive: where from and to, how long, its stops in order with parking tips, notes, and ways to take it on the road. */
function DriveBody({ plan }: { plan: Plan }) {
  const t = useText("trips.trip.guides.driving");
  const { model } = useTripContext();
  const directions = directionsLink(plan, model.trip.places);
  const facts = [
    plan.origin?.text && { label: t("from"), value: plan.origin.text },
    plan.destination?.text && { label: t("to"), value: plan.destination.text },
    plan.estimatedTravel && { label: t("time"), value: plan.estimatedTravel },
    plan.distance && { label: t("distance"), value: plan.distance },
  ].filter((fact): fact is { label: string, value: string } => Boolean(fact));

  const copy = useCopy();
  const copyStops = () => {
    const text = [plan.origin?.text, ...plan.stops.map((stop) => stop.label), plan.destination?.text].filter(Boolean).join("\n");

    return copy(text, t("copied"), t("copyFailed"));
  };

  return (
    <div className="flex flex-col gap-4">
      <Facts items={facts} />
      {plan.stops.length > 0 && (
        <ol className="flex flex-col gap-3">
          {plan.stops.map((stop, index) => (
            <li key={stop.id} className="flex gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-xs font-semibold text-brand-text tabular-nums"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium wrap-anywhere">{stop.label}</span>
                  {stop.optional && <Chip className="bg-priority-optional text-priority-optional-foreground">{t("optional")}</Chip>}
                </div>
                {stop.parkingTip && (
                  <InsetPanel className="flex gap-2 py-2 text-sm">
                    <ParkingSquareIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="leading-relaxed wrap-anywhere">{stop.parkingTip}</span>
                  </InsetPanel>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {plan.notes && (
        <InsetPanel className="border-callout-tip-border bg-callout-tip">
          <p className="text-xs font-semibold text-foreground/80">{t("thingsToKnow")}</p>
          <p className="max-w-prose text-sm leading-relaxed wrap-anywhere">{plan.notes}</p>
        </InsetPanel>
      )}
      <PrivateDetails target={{ id: plan.id, type: "drivingPlan" }} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 pt-3">
        {directions && (
          <Button
            color="primary"
            href={directions}
            rel="noopener noreferrer"
            size="sm"
            target="_blank"
            variant="filled"
          >
            <NavigationIcon aria-hidden="true" />
            {t("openDirections")}
          </Button>
        )}
        {plan.stops.length > 0 && (
          <Button color="secondary" size="sm" variant="outline" onClick={() => void copyStops()}>
            <CopyIcon aria-hidden="true" />
            {t("copyStops")}
          </Button>
        )}
        {plan.links.map((link) => <ExternalLink key={link.url} href={link.url}>{link.label || t("link")}</ExternalLink>)}
      </div>
    </div>
  );
}

/**
 * The driving guide, for trips with a rental car: each rental (pick-up and
 * drop-off), then the drives made with it in trip order, each folding open
 * to its stops, parking tips and directions. `#drive-<id>` opens a drive.
 * Travel opens today's drive; Plan starts folded so the list scans quickly.
 */
type Editing = { kind: "rental", id: string | null } | { kind: "drive", id: string | null };

export function DrivingView() {
  const t = useText("trips.trip.guides.driving");
  const tEdit = useText("trips.edit.guides");
  const canEdit = useCanEdit();
  const [editing, setEditing] = useState<Editing | null>(null);
  const { days, layout, model } = useTripContext();
  const groups: DrivingGroup[] = model.trip.rentsCar ? groupDrivesByRental(model.trip) : [];
  const today = days.find((day) => day.isToday)?.sectionId;
  const [open, setOpen] = useState(() => new Set(groups.flatMap((group) => group.drives)
    .filter((drive) => layout === "travel" && today && drive.sectionIds.includes(today))
    .map((drive) => drive.plan.id)));

  const setDriveOpen = (id: string, isOpen: boolean) => setOpen((current) => {
    const next = new Set(current);

    if (isOpen) {
      next.add(id);
    } else {
      next.delete(id);
    }

    return next;
  });

  useScrollToHash((id) => setDriveOpen(id.replace(/^drive-/, ""), true));

  return (
    <GuidePage
      actions={canEdit && model.trip.rentsCar && (
        <>
          <GuideAddButton onClick={() => setEditing({ id: null, kind: "rental" })}>{tEdit("addRental")}</GuideAddButton>
          <GuideAddButton onClick={() => setEditing({ id: null, kind: "drive" })}>{tEdit("addDrive")}</GuideAddButton>
        </>
      )}
      description={t("description")}
      icon={CarFrontIcon}
      title={t("title")}
    >
      {editing?.kind === "rental" && <RentalSheet rentalId={editing.id} onClose={() => setEditing(null)} />}
      {editing?.kind === "drive" && <DriveSheet planId={editing.id} onClose={() => setEditing(null)} />}
      {!model.trip.rentsCar && <GuideEmpty>{t("noRentalCar")}</GuideEmpty>}
      {model.trip.rentsCar && groups.length === 0 && <GuideEmpty>{t("empty")}</GuideEmpty>}
      <GuideWithMap guide="driving">
        {groups.map((group) => (
          <div key={group.rental?.id ?? "other"} className="flex flex-col gap-3">
            {group.rental
              ? <RentalCard rental={group.rental} onEdit={canEdit ? () => setEditing({ id: group.rental?.id ?? null, kind: "rental" }) : undefined} />
              : <h2 className="mt-2 text-lg font-semibold tracking-tight">{t("otherDrives")}</h2>}
            {group.drives.map(({ plan, sectionIds }) => {
              const day = days.find((candidate) => candidate.sectionId === sectionIds[0]);

              return (
                <DaySection
                  key={plan.id}
                  aside={plan.estimatedTravel}
                  className="scroll-mt-24"
                  editLabel={tEdit("editDrive", { name: plan.title })}
                  icon={day ? undefined : CarFrontIcon}
                  id={`drive-${plan.id}`}
                  leading={day ? <DayBadge className="size-8" isToday={day.isToday} number={day.dayNumber} /> : undefined}
                  open={open.has(plan.id)}
                  title={plan.title}
                  onEdit={canEdit ? () => setEditing({ id: plan.id, kind: "drive" }) : undefined}
                  onOpenChange={(isOpen) => setDriveOpen(plan.id, isOpen)}
                >
                  <DriveBody plan={plan} />
                </DaySection>
              );
            })}
          </div>
        ))}
      </GuideWithMap>
    </GuidePage>
  );
}

"use client";

import {
  CalendarCheckIcon, MapPinIcon, ParkingSquareIcon, SparklesIcon
} from "lucide-react";

import { Link } from "@/components/ui/link";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";

import { mapsLinkFor } from "../../../domain/maps-url";
import { useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { CopyButton } from "../copy-button";
import { PrivateDetails } from "../private-details";

import { Chip, ExternalLink } from "./day-parts";

import type { DayDetail } from "../../../domain/day-detail";
import type { LucideIcon } from "lucide-react";

type Stay = NonNullable<DayDetail["stay"]>;

/** Booking status colours, shared with the day's bookings. */
export const BOOKING_CHIP: Record<"booked_paid" | "booked" | "required" | "optional" | "no_booking" | "pending", string> = {
  booked: "bg-priority-booked text-priority-booked-foreground",
  booked_paid: "bg-priority-must text-priority-must-foreground",
  no_booking: "bg-priority-flexible text-priority-flexible-foreground",
  optional: "bg-priority-optional text-priority-optional-foreground",
  pending: "bg-priority-flexible text-priority-flexible-foreground",
  required: "bg-pace-busy text-pace-busy-foreground",
};

/** Reads a field only the complete trip carries (the shareable stay omits it). */
function privateField<K extends string>(stay: Stay, key: K): string | undefined {
  const value = (stay as Partial<Record<K, unknown>>)[key];

  return typeof value === "string" && value ? value : undefined;
}

/** A practical note (parking, facilities): label above wrapping text, so long notes never crowd the grid. */
function StayNote({ icon: Icon, label, value }: { icon: LucideIcon, label: string, value: string }) {
  return (
    <div className="flex gap-2.5 text-sm">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="leading-relaxed wrap-anywhere">{value}</span>
      </div>
    </div>
  );
}

/**
 * A hotel's details: name, status and area; the short facts (check-in,
 * check-out, breakfast, kitchen) as a grid; longer notes (parking,
 * facilities) and free cancellation on their own rows; then the address
 * with Maps, the planner's note and links. On a day it also links to the
 * hotel's full card on the Hotels page.
 */
export function DayStay({ showHotelLink = true, showNameAndArea = true, stay }: {
  stay: Stay,
  showHotelLink?: boolean,
  /** Off where the card's heading already gives the hotel's name and area (the Hotels page); its status still shows. */
  showNameAndArea?: boolean
}) {
  const t = useText("trips.trip.day");
  const tPrivate = useText("trips.trip.private");
  const dates = useCalendarDates();
  const { layout, model, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const place = stay.placeId ? model.trip.places.find((candidate) => candidate.id === stay.placeId) : undefined;
  const status = privateField(stay, "status") as keyof typeof BOOKING_CHIP | undefined;
  const statusNote = privateField(stay, "statusNote");
  const reservationUrl = privateField(stay, "reservationUrl");
  const freeCancellation = privateField(stay, "freeCancellationUntil");
  const note = privateField(stay, "note");
  const parking = privateField(stay, "parking");
  const facilities = privateField(stay, "facilities");

  const facts = [
    stay.checkInWindow && { label: t("stayFacts.checkIn"), value: stay.checkInWindow },
    stay.checkOutWindow && { label: t("stayFacts.checkOut"), value: stay.checkOutWindow },
    ...(["breakfast", "kitchen"] as const).map((key) => {
      const value = privateField(stay, key);

      return value ? { label: t(`stayFacts.${key}`), value } : null;
    }),
  ].filter((fact): fact is { label: string, value: string } => Boolean(fact));
  const hasLinks = stay.links.length > 0 || Boolean(reservationUrl) || showHotelLink;

  return (
    <div className="flex flex-col gap-4">
      {(showNameAndArea || status || statusNote) && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {showNameAndArea && <p className="text-lg font-semibold tracking-tight wrap-anywhere">{stay.name}</p>}
            {status && <Chip className={BOOKING_CHIP[status]}>{t(`bookingStatus.${status}`)}</Chip>}
            {statusNote && <span className="text-sm text-muted-foreground">{statusNote}</span>}
          </div>
          {showNameAndArea && stay.area && <p className="text-sm text-muted-foreground">{stay.area}</p>}
        </div>
      )}
      {facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
          {facts.map(({ label, value }) => (
            <div key={label} className="flex min-w-0 flex-col bg-card px-3 py-2">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm font-medium wrap-anywhere tabular-nums">{value}</dd>
            </div>
          ))}
          {/* Fills the last cell so an odd count leaves no gap in the grid. */}
          {facts.length % 2 === 1 && <div aria-hidden="true" className="bg-card" />}
        </dl>
      )}
      {(parking || facilities || freeCancellation) && (
        <div className="flex flex-col gap-3">
          {parking && <StayNote icon={ParkingSquareIcon} label={t("stayFacts.parking")} value={parking} />}
          {facilities && <StayNote icon={SparklesIcon} label={t("stayFacts.facilities")} value={facilities} />}
          {freeCancellation && (
            <StayNote icon={CalendarCheckIcon} label={t("stayFacts.freeCancellation")} value={dates.date(freeCancellation)} />
          )}
        </div>
      )}
      {stay.address && (
        <div className="flex flex-col items-start gap-0.5 text-sm">
          <span className="inline-flex items-start gap-2.5">
            <MapPinIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="wrap-anywhere">{stay.address}</span>
            {/* Copying for a taxi or another maps app: for those who see the trip's private details, like booking references. */}
            {"sensitive" in model.trip && <CopyButton className="-mt-2.5" label={tPrivate("address")} value={stay.address} />}
          </span>
          <ExternalLink className="ms-6.5" href={mapsLinkFor({ mapsUrl: place?.mapsUrl, query: stay.address })}>{t("openInMaps")}</ExternalLink>
        </div>
      )}
      {note && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere text-muted-foreground">{note}</p>}
      <PrivateDetails target={{ id: stay.id, type: "accommodation" }} />
      {hasLinks && (
        <div className="flex flex-wrap gap-x-4 border-t border-border/70 pt-3">
          {stay.links.map((link) => <ExternalLink key={link.url} href={link.url}>{link.label || t("directions")}</ExternalLink>)}
          {reservationUrl && <ExternalLink href={reservationUrl}>{t("reservation")}</ExternalLink>}
          {showHotelLink && (
            <Link
              className={`
                inline-flex min-h-11 items-center text-sm font-medium text-brand-text underline-offset-4 outline-none
                hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0
              `}
              href={`${href("accommodations")}#hotel-${stay.id}`}
            >
              {t("allHotelDetails")}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

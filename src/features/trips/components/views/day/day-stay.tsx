"use client";

import { MapPinIcon } from "lucide-react";

import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";

import { mapsLinkFor } from "../../../domain/maps-url";
import { useTripContext } from "../../shell/trip-context";

import { Chip, ExternalLink, Facts } from "./day-parts";

import type { DayDetail } from "../../../domain/day-detail";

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

/**
 * Where the night is spent: name, area and status, the check-in and
 * check-out windows, the address with a Maps link, the practical facts
 * (breakfast, kitchen, parking, facilities) and links.
 */
export function DayStay({ stay }: { stay: Stay }) {
  const t = useText("trips.trip.day");
  const dates = useCalendarDates();
  const { model } = useTripContext();
  const place = stay.placeId ? model.trip.places.find((candidate) => candidate.id === stay.placeId) : undefined;
  const status = privateField(stay, "status") as keyof typeof BOOKING_CHIP | undefined;
  const reservationUrl = privateField(stay, "reservationUrl");
  const freeCancellation = privateField(stay, "freeCancellationUntil");
  const note = privateField(stay, "note");

  const facts = [
    stay.checkInWindow && { label: t("stayFacts.checkIn"), value: stay.checkInWindow },
    stay.checkOutWindow && { label: t("stayFacts.checkOut"), value: stay.checkOutWindow },
    ...(["breakfast", "kitchen", "parking", "facilities"] as const).map((key) => {
      const value = privateField(stay, key);

      return value ? { label: t(`stayFacts.${key}`), value } : null;
    }),
    freeCancellation && { label: t("stayFacts.freeCancellation"), value: dates.date(freeCancellation) },
  ].filter((fact): fact is { label: string, value: string } => Boolean(fact));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-lg font-semibold tracking-tight wrap-anywhere">{stay.name}</p>
        {status && <Chip className={BOOKING_CHIP[status]}>{t(`bookingStatus.${status}`)}</Chip>}
        {stay.area && <p className="basis-full text-sm text-muted-foreground">{stay.area}</p>}
      </div>
      <Facts items={facts} />
      {stay.address && (
        <div className="flex flex-col items-start gap-0.5 text-sm">
          <span className="inline-flex items-start gap-2">
            <MapPinIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="wrap-anywhere">{stay.address}</span>
          </span>
          <ExternalLink className="ms-6" href={mapsLinkFor({ mapsUrl: place?.mapsUrl, query: stay.address })}>{t("openInMaps")}</ExternalLink>
        </div>
      )}
      {note && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere text-muted-foreground">{note}</p>}
      {(stay.links.length > 0 || reservationUrl) && (
        <div className="flex flex-wrap gap-x-4">
          {stay.links.map((link) => <ExternalLink key={link.url} href={link.url}>{link.label || t("directions")}</ExternalLink>)}
          {reservationUrl && <ExternalLink href={reservationUrl}>{t("reservation")}</ExternalLink>}
        </div>
      )}
    </div>
  );
}

import { parseMapsUrl } from "../maps-url";

import { normalize } from "./diff-fields";
import {
  cleanLinks, deleteChange, hasInvalidLink, isHttpUrl, isHttpsUrl, recordChange
} from "./record-changes";

import type { LinkValue } from "./record-changes";
import type { TripChange } from "../../schema/trip-changes";
import type {
  TripAccommodation, TripCarRental, TripDrivingPlan, TripPlace
} from "../../schema/trip-document";

/**
 * Form values and change builders for the records edited on the trip's
 * guide pages: hotels, rental cars, drives (with their stops) and places.
 * Every text field is a plain string, "" for not set.
 */

type Versioned = { id: string, version?: number };

function linksOf(links: { label?: string, url: string }[] | undefined): LinkValue[] {
  return (links ?? []).map((link) => ({ label: link.label ?? "", url: link.url }));
}

// ---------------------------------------------------------------------------
// Hotels
// ---------------------------------------------------------------------------

export type HotelValues = {
  name: string,
  area: string,
  address: string,
  placeId: string,
  checkIn: string,
  checkOut: string,
  checkInWindow: string,
  checkOutWindow: string,
  breakfast: string,
  kitchen: string,
  parking: string,
  facilities: string,
  links: LinkValue[],
  status: string,
  statusNote: string,
  freeCancellationUntil: string,
  reservationUrl: string,
  note: string,
  /** Also make it the hotel of the stay's nights that don't use it yet. */
  assignNights: boolean
};

export function hotelValuesOf(hotel: TripAccommodation | null, draft: { checkIn?: string, checkOut?: string } = {}): HotelValues {
  return {
    address: hotel?.address ?? "",
    area: hotel?.area ?? "",
    assignNights: !hotel,
    breakfast: hotel?.breakfast ?? "",
    checkIn: hotel?.checkIn ?? draft.checkIn ?? "",
    checkInWindow: hotel?.checkInWindow ?? "",
    checkOut: hotel?.checkOut ?? draft.checkOut ?? "",
    checkOutWindow: hotel?.checkOutWindow ?? "",
    facilities: hotel?.facilities ?? "",
    freeCancellationUntil: hotel?.freeCancellationUntil ?? "",
    kitchen: hotel?.kitchen ?? "",
    links: linksOf(hotel?.links),
    name: hotel?.name ?? "",
    note: hotel?.note ?? "",
    parking: hotel?.parking ?? "",
    placeId: hotel?.placeId ?? "",
    reservationUrl: hotel?.reservationUrl ?? "",
    status: hotel?.status ?? "",
    statusNote: hotel?.statusNote ?? "",
  };
}

export type HotelProblem = "nameRequired" | "checkOutBeforeCheckIn" | "linkInvalid" | "reservationInvalid";

export function hotelProblem(values: HotelValues): HotelProblem | null {
  if (!values.name.trim()) {
    return "nameRequired";
  }

  if (values.checkIn && values.checkOut && values.checkOut <= values.checkIn) {
    return "checkOutBeforeCheckIn";
  }

  if (hasInvalidLink(values.links)) {
    return "linkInvalid";
  }

  return values.reservationUrl.trim() && !isHttpUrl(values.reservationUrl) ? "reservationInvalid" : null;
}

function hotelFields({ assignNights: _assignNights, links, ...rest }: HotelValues) {
  return { ...rest, links: cleanLinks(links) };
}

/**
 * Creates or updates a hotel; with `assignNights`, the given nights (the
 * stay's days that use another hotel or none) get it too, each checked
 * against its version.
 */
export function hotelChanges({
  hotel, id, nights, sortOrder, values, version,
}: { hotel: TripAccommodation | null, id: string, values: HotelValues, sortOrder: number, version?: number, nights: Versioned[] }): TripChange[] {
  return [
    ...recordChange({
      after: hotelFields(values), before: hotel ? hotelFields(hotelValuesOf(hotel)) : null, entity: "accommodation", id, sortOrder, version,
    }),
    ...(values.assignNights
      ? nights.flatMap((night) => recordChange({
        after: { accommodationId: id }, before: { accommodationId: "" }, entity: "section", id: night.id, version: night.version,
      }))
      : []),
  ];
}

// ---------------------------------------------------------------------------
// Rental cars
// ---------------------------------------------------------------------------

export type RentalValues = {
  company: string,
  vehicle: string,
  status: string,
  pickUpDate: string,
  pickUpTime: string,
  pickUpLocation: string,
  pickUpPlaceId: string,
  dropOffDate: string,
  dropOffTime: string,
  dropOffLocation: string,
  dropOffPlaceId: string,
  notes: string,
  links: LinkValue[],
  reservationUrl: string
};

export function rentalValuesOf(rental: TripCarRental | null, draft: { pickUpDate?: string, dropOffDate?: string } = {}): RentalValues {
  return {
    company: rental?.company ?? "",
    dropOffDate: rental?.dropOff.date ?? draft.dropOffDate ?? "",
    dropOffLocation: rental?.dropOff.location ?? "",
    dropOffPlaceId: rental?.dropOff.placeId ?? "",
    dropOffTime: rental?.dropOff.time ?? "",
    links: linksOf(rental?.links),
    notes: rental?.notes ?? "",
    pickUpDate: rental?.pickUp.date ?? draft.pickUpDate ?? "",
    pickUpLocation: rental?.pickUp.location ?? "",
    pickUpPlaceId: rental?.pickUp.placeId ?? "",
    pickUpTime: rental?.pickUp.time ?? "",
    reservationUrl: rental?.reservationUrl ?? "",
    status: rental?.status ?? "",
    vehicle: rental?.vehicle ?? "",
  };
}

export type RentalProblem =
  "companyRequired" | "pickUpDateRequired" | "dropOffDateRequired" | "dropOffBeforePickUp" | "linkInvalid" | "reservationInvalid";

export function rentalProblem(values: RentalValues): RentalProblem | null {
  if (!values.company.trim()) {
    return "companyRequired";
  }

  if (!values.pickUpDate) {
    return "pickUpDateRequired";
  }

  if (!values.dropOffDate) {
    return "dropOffDateRequired";
  }

  // Same rule as the database: never back before the pick-up.
  const sameDayTooEarly = values.dropOffDate === values.pickUpDate && values.pickUpTime && values.dropOffTime && values.dropOffTime <= values.pickUpTime;

  if (values.dropOffDate < values.pickUpDate || sameDayTooEarly) {
    return "dropOffBeforePickUp";
  }

  if (hasInvalidLink(values.links)) {
    return "linkInvalid";
  }

  return values.reservationUrl.trim() && !isHttpUrl(values.reservationUrl) ? "reservationInvalid" : null;
}

export function rentalChanges({
  id, rental, sortOrder, values, version,
}: { rental: TripCarRental | null, id: string, values: RentalValues, sortOrder: number, version?: number }): TripChange[] {
  const fields = (input: RentalValues) => ({ ...input, links: cleanLinks(input.links) });

  return recordChange({
    after: fields(values), before: rental ? fields(rentalValuesOf(rental)) : null, entity: "carRental", id, sortOrder, version,
  });
}

// ---------------------------------------------------------------------------
// Drives and their stops
// ---------------------------------------------------------------------------

export type StopValues = {
  id: string,
  label: string,
  optional: boolean,
  parkingTip: string,
  placeId: string
};

export type DriveValues = {
  title: string,
  originText: string,
  originPlaceId: string,
  destinationText: string,
  destinationPlaceId: string,
  estimatedTravel: string,
  distance: string,
  notes: string,
  links: LinkValue[],
  /** The stops in order; new ones carry a fresh id. */
  stops: StopValues[],
  /** A new drive only: the day it's used on ("" for none yet). */
  sectionId: string
};

export function driveValuesOf(plan: TripDrivingPlan | null, sectionId = ""): DriveValues {
  return {
    destinationPlaceId: plan?.destination?.placeId ?? "",
    destinationText: plan?.destination?.text ?? "",
    distance: plan?.distance ?? "",
    estimatedTravel: plan?.estimatedTravel ?? "",
    links: linksOf(plan?.links),
    notes: plan?.notes ?? "",
    originPlaceId: plan?.origin?.placeId ?? "",
    originText: plan?.origin?.text ?? "",
    sectionId: plan ? "" : sectionId,
    stops: (plan?.stops ?? []).map((stop) => ({
      id: stop.id, label: stop.label, optional: stop.optional, parkingTip: stop.parkingTip ?? "", placeId: stop.placeId ?? "",
    })),
    title: plan?.title ?? "",
  };
}

export function newStop(): StopValues {
  return {
    id: crypto.randomUUID(), label: "", optional: false, parkingTip: "", placeId: "",
  };
}

export type DriveProblem = "titleRequired" | "stopLabelRequired" | "linkInvalid";

export function driveProblem(values: DriveValues): DriveProblem | null {
  if (!values.title.trim()) {
    return "titleRequired";
  }

  if (values.stops.some((stop) => !stop.label.trim())) {
    return "stopLabelRequired";
  }

  return hasInvalidLink(values.links) ? "linkInvalid" : null;
}

/** True when a save adds, removes or reorders stops, so every stop is renumbered and the trip's revision is checked. */
export function driveRenumbersStops(plan: TripDrivingPlan | null, values: DriveValues): boolean {
  const before = (plan?.stops ?? []).map((stop) => stop.id);
  const after = values.stops.map((stop) => stop.id);

  return before.length !== after.length || before.some((id, index) => after[index] !== id);
}

function stopFields({ id: _id, ...stop }: StopValues) {
  return stop;
}

type DriveChangeInput = {
  plan: TripDrivingPlan | null,
  id: string,
  values: DriveValues,
  sortOrder: number,
  version?: number,
  versionOf: (id: string) => number | undefined
};

/**
 * Creates or updates a drive and its stops. Removed stops are deleted; when
 * stops are added, removed or reordered every stop gets its new position
 * (deletes leave gaps, and the order is checked when the set ends). A new
 * drive with a day is set as that day's drive.
 */
export function driveChanges({
  id, plan, sortOrder, values, version, versionOf,
}: DriveChangeInput): TripChange[] {
  const fields = ({
    links, sectionId: _sectionId, stops: _stops, ...scalars
  }: DriveValues) => ({ ...scalars, links: cleanLinks(links) });
  const renumber = driveRenumbersStops(plan, values);
  const beforeStops = new Map(driveValuesOf(plan).stops.map((stop) => [stop.id, stop]));
  const keep = new Set(values.stops.map((stop) => stop.id));

  const stopChanges = values.stops.flatMap((stop, index): TripChange[] => {
    const before = beforeStops.get(stop.id);

    if (!before) {
      return recordChange({
        after: { ...stopFields(stop), planId: id }, before: null, entity: "drivingStop", id: stop.id, sortOrder: index,
      });
    }

    const changes = recordChange({
      after: stopFields(stop), before: stopFields(before), entity: "drivingStop", id: stop.id, version: versionOf(stop.id),
    });

    if (!renumber) {
      return changes;
    }

    // Renumbered: the position rides along with any field change.
    if (changes.length > 0 && changes[0].op === "update") {
      return [{ ...changes[0], fields: { ...changes[0].fields, sortOrder: index } } as TripChange];
    }

    return [{
      entity: "drivingStop", fields: { sortOrder: index }, id: stop.id, op: "update",
    } as TripChange];
  });

  return [
    ...recordChange({
      after: fields(values), before: plan ? fields(driveValuesOf(plan)) : null, entity: "drivingPlan", id, sortOrder, version,
    }),
    ...[...beforeStops.keys()].filter((stopId) => !keep.has(stopId)).map((stopId) => deleteChange("drivingStop", stopId, versionOf(stopId))),
    ...stopChanges,
    ...(!plan && values.sectionId
      ? recordChange({
        after: { drivingPlanId: id }, before: { drivingPlanId: "" }, entity: "section", id: values.sectionId, version: versionOf(values.sectionId),
      })
      : []),
  ];
}

// ---------------------------------------------------------------------------
// Places
// ---------------------------------------------------------------------------

export type PlaceValues = {
  name: string,
  kind: TripPlace["kind"],
  locality: string,
  address: string,
  /** e.g. "Breakfast", "Dinner". */
  mealTypes: string[],
  notes: string,
  links: LinkValue[],
  mapsUrl: string,
  googlePlaceId: string
};

export function placeValuesOf(place: TripPlace | null, kind: TripPlace["kind"] = "restaurant"): PlaceValues {
  return {
    address: place?.address ?? "",
    googlePlaceId: place?.googlePlaceId ?? "",
    kind: place?.kind ?? kind,
    links: linksOf(place?.links),
    locality: place?.locality ?? "",
    mapsUrl: place?.mapsUrl ?? "",
    mealTypes: place?.mealTypes ?? [],
    name: place?.name ?? "",
    notes: place?.notes ?? "",
  };
}

export type PlaceProblem = "nameRequired" | "mapsLinkInvalid" | "linkInvalid";

export function placeProblem(values: PlaceValues): PlaceProblem | null {
  if (!values.name.trim()) {
    return "nameRequired";
  }

  if (values.mapsUrl.trim() && !isHttpsUrl(values.mapsUrl)) {
    return "mapsLinkInvalid";
  }

  return hasInvalidLink(values.links) ? "linkInvalid" : null;
}

function placeFields(values: PlaceValues) {
  return {
    ...values,
    links: cleanLinks(values.links),
    mealTypes: values.mealTypes.map((meal) => meal.trim()).filter(Boolean),
  };
}

/**
 * Creates or updates a place. A new or changed Maps link also pins the
 * place: its coordinates, and its Google place id when none is given.
 * Removing the link unpins coordinates that came from it.
 */
export function placeChanges({
  id, place, sortOrder, values, version,
}: { place: TripPlace | null, id: string, values: PlaceValues, sortOrder: number, version?: number }): TripChange[] {
  const after: Record<string, unknown> = placeFields(values);
  const mapsUrl = normalize(values.mapsUrl) as string | undefined;

  if (!mapsUrl && place?.mapsUrl && place.coordinateSource === "maps_url") {
    Object.assign(after, { coordinateSource: null, lat: null, lng: null });
  }

  if (mapsUrl && mapsUrl !== place?.mapsUrl) {
    const info = parseMapsUrl(mapsUrl);

    if (info.coordinates) {
      Object.assign(after, { coordinateSource: "maps_url", lat: info.coordinates.lat, lng: info.coordinates.lng });
    }

    if (info.googlePlaceId && !values.googlePlaceId.trim()) {
      after.googlePlaceId = info.googlePlaceId;
    }
  }

  // The pin is compared only when the Maps link changed it (`after` carries it then).
  const before = place
    ? {
      ...placeFields(placeValuesOf(place)), coordinateSource: place.coordinateSource, lat: place.coordinates?.lat, lng: place.coordinates?.lng,
    }
    : null;

  return recordChange({
    after, before, entity: "place", id, sortOrder, version,
  });
}

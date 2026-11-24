"use client";

import {
  CarFrontIcon, NavigationIcon, ParkingSquareIcon, RouteIcon
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";

import { directionsLink } from "../../../domain/driving-guide";
import { mapsLinkFor } from "../../../domain/maps-url";
import { useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";

import { ExternalLink } from "./day-parts";

import type { DayDetail } from "../../../domain/day-detail";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

function Row({ children, icon: Icon, title }: { icon: LucideIcon, title: string, children: ReactNode }) {
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <Icon aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-medium wrap-anywhere">{title}</p>
        {children}
      </div>
    </li>
  );
}

/**
 * The drive and parking as compact rows. The drive opens straight in Google
 * Maps with its stops (what a driver needs that morning); the driving guide
 * holds the full route, stops and parking tips.
 */
export function DayGettingAround({ detail }: { detail: DayDetail }) {
  const t = useText("trips.trip.day");
  const tDriving = useText("trips.trip.guides.driving");
  const { layout, model, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const plan = detail.drivingPlan;
  const parking = detail.section.details.parking;
  const parkingPlace = detail.parkingPlace;

  return (
    <ul className="divide-y divide-border/70">
      {plan && (() => {
        const from = plan.origin?.text;
        const to = plan.destination?.text;
        const route = from && to ? t("driveRoute", { from, to }) : null;
        const directions = directionsLink(plan, model.trip.places);
        const facts = [
          route === plan.title ? null : route,
          plan.estimatedTravel,
          plan.distance,
          plan.stops.length > 0 ? t("stops", { count: plan.stops.length }) : null,
        ].filter(Boolean).join(" · ");

        return (
          <Row icon={CarFrontIcon} title={plan.title}>
            {facts && <p className="text-sm text-muted-foreground tabular-nums">{facts}</p>}
            {/* Directions lead (what a driver needs that morning); the guide has the full route. */}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {directions && (
                <Button href={directions} rel="noopener noreferrer" size="sm" target="_blank">
                  <NavigationIcon aria-hidden="true" />
                  {tDriving("openDirections")}
                </Button>
              )}
              <Button color="secondary" href={`${href("driving")}#drive-${plan.id}`} size="sm" variant="outline">
                <RouteIcon aria-hidden="true" />
                {t("openDrivingGuide")}
              </Button>
            </div>
          </Row>
        );
      })()}
      {(parking || parkingPlace) && (
        <Row icon={ParkingSquareIcon} title={parkingPlace?.name ?? t("parking")}>
          {parking && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere text-muted-foreground">{parking}</p>}
          {parkingPlace && (
            <ExternalLink
              className="self-start"
              href={mapsLinkFor({ mapsUrl: parkingPlace.mapsUrl, query: parkingPlace.address ?? parkingPlace.name })}
            >
              {t("openInMaps")}
            </ExternalLink>
          )}
        </Row>
      )}
    </ul>
  );
}

export function hasGettingAround(detail: DayDetail): boolean {
  return detail.selfDrive && Boolean(detail.drivingPlan || detail.parkingPlace || detail.section.details.parking);
}

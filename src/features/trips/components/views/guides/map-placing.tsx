"use client";

import { MapPinPlusIcon, PencilIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";

import {
  FindPlaces, PlaceSearch, missingKey, placingTargetOf
} from "./map-lookup";

import type { FoundLocation } from "./map-lookup";
import type { PlacingTarget } from "../../../domain/edit/place-on-map";
import type { MapMissing } from "../../../domain/map-features";
import type { LocatedPlace } from "../../../types";

/** The order the groups are listed in: what the trip already knows best first. */
const GROUPS = ["place", "stay", "item", "stop", "routeEnd"] as const satisfies readonly MapMissing["type"][];

/**
 * While something is being placed: says what to do, offers a search for it,
 * and saves or drops the spot. Shown above the map so it stays in view on a
 * phone.
 */
export function PlacingBar({
  hasSpot, isFound, isSaving, name, onCancel, onFound, onSave,
}: {
  name: string,
  hasSpot: boolean,
  /** The spot is where a search found the place, not yet adjusted by hand. */
  isFound: boolean,
  isSaving: boolean,
  onSave: () => void,
  onCancel: () => void,
  /** A search found the place; without it no search is offered. */
  onFound?: (place: LocatedPlace) => void
}) {
  const t = useText("trips.trip.guides.map.placing");

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-brand-subtle px-4 py-3" role="status">
      <p className="min-w-0 flex-1 basis-48 text-sm font-medium wrap-anywhere">{t(isFound ? "found" : hasSpot ? "adjust" : "tap", { name })}</p>
      <div className="flex gap-2">
        <Button color="secondary" disabled={isSaving} size="sm" variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
        <Button disabled={!hasSpot || isSaving} size="sm" onClick={onSave}>{t("save")}</Button>
      </div>
      {onFound && <PlaceSearch name={name} onFound={onFound} />}
    </div>
  );
}

/**
 * What the trip names but the map can't draw yet, by kind, each with a way to
 * place it by hand. Planners in Plan only.
 */
export function MissingLocations({
  disabled, missing, onEditPlace, onPlace, onSaveFound,
}: {
  missing: MapMissing[],
  disabled: boolean,
  onPlace: (target: PlacingTarget) => void,
  /** Opens one of the trip's places to edit it (its name, or the Maps link a lookup needs). */
  onEditPlace?: (placeId: string) => void,
  /** Saves what a lookup found; without it no lookup is offered. */
  onSaveFound?: (found: FoundLocation[]) => Promise<boolean>
}) {
  const t = useText("trips.trip.guides.map");

  return (
    <section aria-labelledby="map-missing-title" className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold" id="map-missing-title">{t("missingList.title")}</h2>
      <p className="text-sm text-muted-foreground">{t("missing", { count: missing.length })}</p>
      {onSaveFound && missing.length > 0 && <FindPlaces disabled={disabled} entries={missing} onSave={onSaveFound} />}
      {GROUPS.map((group) => {
        const entries = missing.filter((entry) => entry.type === group);

        return entries.length > 0 && (
          <details key={group} className="rounded-2xl border border-border bg-card">
            <summary
              className={`
                cursor-pointer rounded-2xl px-4 py-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring
              `}
            >
              {t(`missingList.groups.${group}`, { count: entries.length })}
            </summary>
            <ul className="flex flex-col border-t border-border px-2 py-1">
              {entries.map((entry) => (
                <li key={missingKey(entry)} className="flex min-h-11 items-center gap-2 ps-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{entry.name}</span>
                  {entry.type === "place" && onEditPlace && (
                    <Button
                      iconOnly
                      aria-label={t("missingList.editNamed", { name: entry.name })}
                      color="secondary"
                      disabled={disabled}
                      size="sm"
                      variant="ghost"
                      onClick={() => onEditPlace(entry.placeId)}
                    >
                      <PencilIcon aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    aria-label={t("missingList.placeNamed", { name: entry.name })}
                    color="secondary"
                    disabled={disabled}
                    size="sm"
                    variant="ghost"
                    onClick={() => onPlace(placingTargetOf(entry))}
                  >
                    <MapPinPlusIcon aria-hidden="true" />
                    {t("missingList.place")}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </section>
  );
}

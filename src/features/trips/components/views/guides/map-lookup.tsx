"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useText } from "@/hooks/use-text";
import { HTTP_STATUS_CODES, isHttpClientError } from "@/lib/http";

import {
  useFindPlaces, useLocatePlace, useRefreshPlaces, useSuggestPlaces
} from "../../../api/mutations";
import { PLACES_FIND_BATCH, PLACE_SEARCH_MAX_LENGTH, PLACE_SEARCH_MIN_LENGTH } from "../../../schema/requests";
import { useTripContext } from "../../shell/trip-context";

import type { PlacingTarget } from "../../../domain/edit/place-on-map";
import type { MapMissing } from "../../../domain/map-features";
import type { PlaceFindTarget } from "../../../schema/requests";
import type { FoundTarget, LocatedPlace, PlaceSuggestion } from "../../../types";

/* Looking places up with Google, through the server. Every lookup is billed, so nothing here runs until the person asks. */

/** The application's own cap on lookups was reached (429): no more until tomorrow, placing by hand still works. */
const isLookupLimit = (error: unknown): boolean =>
  isHttpClientError(error) && error.response?.status === HTTP_STATUS_CODES.TOO_MANY_REQUESTS;

/** A refresh comes in batches; this many at most for one visit to the map. */
const MAX_REFRESH_ROUNDS = 10;

/**
 * Google lets its coordinates be kept for 30 days, so when a planner opens
 * the map the old ones are fetched again, once a visit. Quiet either way:
 * when it fails, the nightly clean-up removes what has expired.
 */
export function useKeepPlacesFresh(enabled: boolean) {
  const { tripId } = useTripContext();
  const { mutateAsync } = useRefreshPlaces(tripId);
  const started = useRef(false);

  useEffect(() => {
    if (!enabled || started.current) {
      return;
    }

    started.current = true;

    void (async () => {
      try {
        for (let round = 0; round < MAX_REFRESH_ROUNDS; round += 1) {
          if (!(await mutateAsync()).more) {
            break;
          }
        }
      } catch {
        // Nothing to tell the person: the map works as it is.
      }
    })();
  }, [enabled, mutateAsync]);
}

/**
 * Finds a place by name or address. The search runs when it is submitted,
 * never per keystroke: one billed request a search. Picking a result reports
 * where the place is.
 */
export function PlaceSearch({ name, onFound }: { name: string, onFound: (place: LocatedPlace) => void }) {
  const t = useText("trips.trip.guides.map.search");
  const { tripId } = useTripContext();
  const suggest = useSuggestPlaces(tripId);
  const locate = useLocatePlace(tripId);
  const [text, setText] = useState(name.slice(0, PLACE_SEARCH_MAX_LENGTH));
  // Google prices a search and the place picked from it together, by this token.
  const [sessionToken, setSessionToken] = useState(() => crypto.randomUUID());
  const [results, setResults] = useState<PlaceSuggestion[] | null>(null);
  const isBusy = suggest.isPending || locate.isPending;
  const failed = suggest.isError || locate.isError;
  const paused = isLookupLimit(suggest.error) || isLookupLimit(locate.error);

  const search = async () => {
    setResults(null);
    locate.reset();

    try {
      setResults(await suggest.mutateAsync({ sessionToken, text: text.trim() }));
    } catch {
      // Shown from the mutation's state: the person can still tap the map.
    }
  };
  const pick = async (suggestion: PlaceSuggestion) => {
    try {
      onFound(await locate.mutateAsync({ googlePlaceId: suggestion.googlePlaceId, sessionToken }));
      setResults(null);
      setSessionToken(crypto.randomUUID());
    } catch {
      // As above.
    }
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <form
        className="flex gap-2"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <Input
          aria-label={t("label", { name })}
          enterKeyHint="search"
          maxLength={PLACE_SEARCH_MAX_LENGTH}
          placeholder={t("placeholder")}
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button color="secondary" disabled={isBusy || text.trim().length < PLACE_SEARCH_MIN_LENGTH} type="submit" variant="outline">
          <SearchIcon aria-hidden="true" />
          {t("submit")}
        </Button>
      </form>
      <div aria-live="polite" className="empty:hidden">
        {failed && <p className="text-sm text-muted-foreground">{t(paused ? "paused" : "unavailable")}</p>}
        {!failed && results?.length === 0 && <p className="text-sm text-muted-foreground">{t("none")}</p>}
        {!failed && results && results.length > 0 && (
          <ul aria-label={t("results")} className="flex flex-col rounded-xl border border-border bg-card p-1">
            {results.map((suggestion) => (
              <li key={suggestion.googlePlaceId}>
                <button
                  className={`
                    flex min-h-11 w-full flex-col justify-center rounded-lg px-3 py-1.5 text-start text-sm outline-none hover:bg-muted
                    focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60
                  `}
                  disabled={isBusy}
                  type="button"
                  onClick={() => void pick(suggestion)}
                >
                  <span className="font-medium wrap-anywhere">{suggestion.name}</span>
                  {suggestion.detail && <span className="wrap-anywhere text-muted-foreground">{suggestion.detail}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** A stable name for something missing from the map, for lists. */
export const missingKey = (entry: MapMissing): string => {
  switch (entry.type) {
    case "place":
      return entry.placeId;
    case "stay":
      return entry.accommodationId;
    case "item":
      return entry.itemId;
    case "stop":
      return entry.stopId;
    default:
      return `${entry.drivingPlanId}:${entry.end}`;
  }
};

/** What placing it gives a spot to. */
export const placingTargetOf = (entry: MapMissing): PlacingTarget => (
  entry.type === "place" ? { name: entry.name, placeId: entry.placeId, type: "place" } : entry
);

/** How the server is asked about it: by id only; it reads what to search for from the trip. */
const findTargetOf = (entry: MapMissing): PlaceFindTarget => {
  switch (entry.type) {
    case "place":
      return { placeId: entry.placeId, type: "place" };
    case "stay":
      return { accommodationId: entry.accommodationId, type: "stay" };
    case "item":
      return { itemId: entry.itemId, type: "item" };
    case "stop":
      return { stopId: entry.stopId, type: "stop" };
    default:
      return { drivingPlanId: entry.drivingPlanId, end: entry.end, type: "routeEnd" };
  }
};

/** Something missing from the map and where a lookup found it. */
export type FoundLocation = { key: string, name: string, target: PlacingTarget, found: LocatedPlace };

/**
 * Looks up, in one go, everything the map is missing, then lists what was
 * found to be checked before any of it is saved: a place by its Google id or
 * Maps link, the rest by name, which can match the wrong place. `onSave`
 * answers whether the save went through.
 */
export function FindPlaces({
  disabled, entries, onSave,
}: { entries: MapMissing[], disabled: boolean, onSave: (found: FoundLocation[]) => Promise<boolean> }) {
  const t = useText("trips.trip.guides.map.find");
  const { tripId } = useTripContext();
  const find = useFindPlaces(tripId);
  const [progress, setProgress] = useState<{ done: number, total: number } | null>(null);
  const [found, setFound] = useState<FoundLocation[] | null>(null);
  const [notFound, setNotFound] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  const run = async () => {
    // As they are now: what is saved later leaves `entries`.
    const asked = entries;
    const located: FoundLocation[] = [];
    let answered = 0;

    setFound(null);
    setProgress({ done: 0, total: asked.length });

    try {
      // In turns, so a long list stays inside the server's limits and the count moves.
      for (let start = 0; start < asked.length; start += PLACES_FIND_BATCH) {
        const batch = asked.slice(start, start + PLACES_FIND_BATCH);
        const results: FoundTarget[] = await find.mutateAsync(batch.map(findTargetOf));

        answered += results.length;

        for (const result of results) {
          const entry = batch[result.index];

          if (entry && result.found) {
            located.push({
              found: result.found, key: missingKey(entry), name: entry.name, target: placingTargetOf(entry),
            });
          }
        }

        setProgress({ done: Math.min(start + PLACES_FIND_BATCH, asked.length), total: asked.length });
      }
    } catch {
      // What was found before the failure is still offered; the notice comes from the mutation's state.
    }

    setFound(answered > 0 ? located : null);
    setNotFound(answered - located.length);
    setProgress(null);
  };
  const saveFound = async () => {
    if (!found) {
      return;
    }

    setIsSaving(true);

    if (await onSave(found)) {
      setFound(null);
    }

    setIsSaving(false);
  };

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4">
      {found === null && (
        <>
          <p className="text-sm text-muted-foreground">{t("hint")}</p>
          <div>
            <Button color="secondary" disabled={disabled || progress !== null} size="sm" variant="outline" onClick={() => void run()}>
              <SearchIcon aria-hidden="true" />
              {t("start", { count: entries.length })}
            </Button>
          </div>
        </>
      )}
      <div aria-live="polite" className="flex flex-col gap-1 empty:hidden">
        {progress && <p className="text-sm text-muted-foreground">{t("progress", progress)}</p>}
        {find.isError && !progress && (
          <p className="text-sm text-muted-foreground">{t(isLookupLimit(find.error) ? "paused" : "unavailable")}</p>
        )}
        {found && <p className="text-sm font-medium">{t("result", { count: found.length })}</p>}
        {found && notFound > 0 && <p className="text-sm text-muted-foreground">{t("notFound", { count: notFound })}</p>}
      </div>
      {found && (
        <>
          <ul className="flex max-h-96 flex-col overflow-y-auto">
            {found.map((entry) => (
              <li key={entry.key} className="flex min-h-11 items-center gap-2">
                <span className="flex min-w-0 flex-1 flex-col py-1 text-sm">
                  <span className="font-medium wrap-anywhere">{entry.name}</span>
                  {entry.found.address && <span className="wrap-anywhere text-muted-foreground">{entry.found.address}</span>}
                </span>
                <Button
                  iconOnly
                  aria-label={t("remove", { name: entry.name })}
                  color="secondary"
                  disabled={isSaving}
                  variant="ghost"
                  onClick={() => setFound(found.filter((other) => other.key !== entry.key))}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            {found.length > 0 && (
              <Button disabled={isSaving || disabled} size="sm" onClick={() => void saveFound()}>{t("save", { count: found.length })}</Button>
            )}
            <Button color="secondary" disabled={isSaving} size="sm" variant="ghost" onClick={() => setFound(null)}>{t("discard")}</Button>
          </div>
        </>
      )}
    </div>
  );
}

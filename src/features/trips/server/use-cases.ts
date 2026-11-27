import "server-only";

import { AccessDeniedError, authorize, authorizeMember } from "@/features/access/authorize";
import { actorOf, permissionsOf } from "@/features/access/viewer";

import { daysBetween, eachDate } from "@/utils/calendar-dates";

import { resolveTripDay, tripDayInput } from "../domain/current-day";
import { planDateRangeChange } from "../domain/date-range";
import { localDateAt } from "../domain/local-time";
import { mapsUrlSearchText, parseMapsUrl } from "../domain/maps-url";
import { VIEWER_SNAPSHOT_FORMAT, parseTripDocument, parseTripDocumentValue } from "../domain/parse-trip-document";
import { projectTrip } from "../domain/project-trip";
import { remapTripIds } from "../domain/remap-ids";
import { slugify } from "../domain/slug";
import { summarizeTripDocument } from "../domain/summary";
import { tripPhase } from "../domain/trip-list";
import { validateTripDocument } from "../domain/validate-trip-document";
import { TRIP_SCHEMA_VERSION, sectionSchema, tripDocumentSchema } from "../schema/trip-document";

import { MapAccessError, TripError } from "./errors";
import { applyOperations } from "./persistence/apply-operations";
import { toDatabaseOperations } from "./persistence/change-columns";
import { dateRangeOperations } from "./persistence/date-range-operations";
import { documentToSnapshot, snapshotToDocument } from "./persistence/document-snapshot";
import { assertSnapshotConstraints } from "./persistence/snapshot-constraints";
import { PlacesLookupError, createPlacesLookup } from "./places-lookup";
import { mapLoadLimits, refuseAllUsage } from "./usage";

import type { TripChangeOperation, TripSnapshot } from "./persistence/trip-snapshot";
import type { PlacesLookup } from "./places-lookup";
import type { StoredTripSnapshot, TripsRepository } from "./repository";
import type { UsageMeter } from "./usage";
import type { NextTripWindow } from "../domain/date-range";
import type {
  CreateTripRequest, PlaceFindTarget, PlaceLocateRequest, PlaceSuggestRequest
} from "../schema/requests";
import type { TripChangeSet } from "../schema/trip-changes";
import type { TodoStatus, TripDocument } from "../schema/trip-document";
import type {
  DateRangePreview,
  FoundTarget,
  ImportPreview,
  LocatedPlace,
  MapAccess,
  PlaceSuggestion,
  PlacesRefreshResult,
  RestorePreview,
  TodoStatusResult,
  TripListItem,
  TripReadModel,
  TripSnapshotKind,
  TripSnapshotListItem,
} from "../types";
import type { Viewer } from "@/features/access/viewer";

type TripServiceDependencies = {
  /** Scoped to the viewer's workspace (see `server/context.ts`). */
  repository: TripsRepository,
  /** Google place lookups; without it they answer "not set up". Only the members' web context has one. */
  places?: PlacesLookup,
  /** Counts what is billed (map loads) against the application's caps; without it every such use is refused. */
  usage?: UsageMeter,
  /** What the browser needs to draw a map (the browser key), or null when maps are not set up. */
  mapAccess?: () => MapAccess | null,
  now?: () => Date,
  newId?: () => string
};

/** Localised title for days the app creates (e.g. "Sat 1 March"). */
export type NewDayTitle = (date: string) => string;

/**
 * A whole trip must stay valid Trip JSON after every write, so it can always
 * be exported and imported again, and must meet the database's row
 * constraints, so a write is refused before it starts rather than half-way.
 */
function assertValidSnapshot(snapshot: TripSnapshot): void {
  const result = parseTripDocumentValue(snapshotToDocument(snapshot));

  if (!result.ok) {
    throw TripError.invalid("invalid_trip", result.issues[0]?.path, result.issues);
  }

  assertSnapshotConstraints(snapshot);
}

/**
 * Looking places up with Google is billed to the project, so it has a
 * permission of its own and is for signed-in members editing the trip:
 * never a share link, and never anything that is not a member (MCP).
 */
function authorizeLookup(viewer: Viewer, tripId: string) {
  authorize(viewer, "trip.edit", tripId);
  authorize(viewer, "places.lookup", tripId);

  if (viewer.kind !== "member") {
    throw new AccessDeniedError("forbidden");
  }
}

/** Snapshots hold the whole trip, private details included. */
function authorizeSnapshots(viewer: Viewer, tripId: string) {
  authorize(viewer, "trip.edit", tripId);
  authorize(viewer, "trip.viewPrivate", tripId);
}

/** Restoring replaces everything, as importing a file over the trip does. */
function authorizeRestore(viewer: Viewer, tripId: string) {
  authorizeSnapshots(viewer, tripId);
  authorize(viewer, "trip.delete", tripId);
}

const titleKey = (title: string) => title.trim().toLocaleLowerCase();

/**
 * To-dos keep the ticks they have now (done or open, when and by whom):
 * restoring a plan shouldn't undo what people have already done. A to-do is
 * the same one by id, or else by title: importing a file gives every record a
 * new id, so undoing an import can only recognise its to-dos by name. Each
 * current to-do lends its tick to at most one restored to-do.
 */
function withCurrentTicks(restored: TripSnapshot, current: TripSnapshot): TripSnapshot {
  const byId = new Map(current.todos.map((todo) => [todo.id, todo]));
  const restoredIds = new Set(restored.todos.map((todo) => todo.id));
  const byTitle = new Map<string, TripSnapshot["todos"]>();

  // Only to-dos no restored one claims by id can be matched by title.
  for (const todo of current.todos.filter((candidate) => !restoredIds.has(candidate.id))) {
    byTitle.set(titleKey(todo.title), [...byTitle.get(titleKey(todo.title)) ?? [], todo]);
  }

  return {
    ...restored,
    todos: restored.todos.map((todo) => {
      const tick = byId.get(todo.id) ?? byTitle.get(titleKey(todo.title))?.shift();

      return tick
        ? { ...todo, completed_at: tick.completed_at, completed_by: tick.completed_by, status: tick.status }
        : todo;
    }),
  };
}

/**
 * Google lets its coordinates be kept for 30 days. They are fetched again
 * once they are this old, which leaves days for a planner to open the map
 * before the nightly clean-up removes them (see the expiry migration).
 */
const REFRESH_AFTER_MS = 21 * 24 * 60 * 60 * 1000;
/** How many places one refresh request fetches again; the browser asks again while more are due. */
const REFRESH_BATCH = 20;

const roundCoordinate = (value: number) => Number(value.toFixed(6));

/**
 * A saved version outlives Google's 30-day limit, so it holds no coordinates
 * that came from Google: those places keep their Google id, and one lookup
 * after a restore puts them back on the map.
 */
function withoutFetchedCoordinates(document: TripDocument): TripDocument {
  return {
    ...document,
    places: document.places.map((place) => {
      if (place.coordinateSource !== "google_places") {
        return place;
      }

      const { coordinateSource: _source, coordinates: _coordinates, ...rest } = place;

      return rest;
    }),
  };
}

/** Only a moved-on trip revision is worth a retry; other conflicts would fail the same way again. */
const isStaleRevision = (error: unknown) => error instanceof TripError && error.details?.code === "stale";

/**
 * Every trip use-case. Route handlers and (later) MCP tools call only this.
 * Each method authorises the viewer before touching data; validation,
 * projection and transactions live here and in the database functions, never
 * in UI code.
 */
export function createTripService({
  mapAccess = () => null,
  newId = () => globalThis.crypto.randomUUID(),
  now = () => new Date(),
  places = createPlacesLookup({ apiKey: "", claim: () => Promise.resolve(false) }),
  repository,
  usage = refuseAllUsage,
}: TripServiceDependencies) {
  async function loadSnapshot(tripId: string): Promise<StoredTripSnapshot> {
    const snapshot = await repository.getSnapshot(tripId);

    if (!snapshot) {
      throw TripError.notFound();
    }

    return snapshot;
  }

  function todayOf(trip: Parameters<typeof tripDayInput>[0]) {
    return resolveTripDay(tripDayInput(trip), now());
  }

  /**
   * Validates `build(snapshot)` against the current trip, then writes it at
   * the revision it was validated against. With `expectedRevision` null (a
   * single-record edit), a concurrent write retries once on a fresh read;
   * otherwise a changed trip is stale. `beforeWrite` runs once the change
   * passed every check, right before it's written (e.g. to save a snapshot).
   */
  async function writeOperations(
    viewer: Viewer,
    tripId: string,
    expectedRevision: number | null,
    build: (snapshot: StoredTripSnapshot) => TripChangeOperation[],
    beforeWrite?: (snapshot: StoredTripSnapshot) => Promise<void>,
  ): Promise<number> {
    for (let attempt = 0; ; attempt += 1) {
      const snapshot = await loadSnapshot(tripId);

      if (expectedRevision !== null && snapshot.revision !== expectedRevision) {
        throw TripError.stale();
      }

      const operations = build(snapshot);
      assertValidSnapshot(applyOperations(snapshot, operations, snapshot.versions));
      await beforeWrite?.(snapshot);

      try {
        return await repository.applyChanges(tripId, snapshot.revision, operations, actorOf(viewer));
      } catch (error) {
        if (expectedRevision === null && attempt === 0 && isStaleRevision(error)) {
          continue;
        }

        throw error;
      }
    }
  }

  async function getTrip(viewer: Viewer, tripId: string): Promise<TripReadModel> {
    authorize(viewer, "trip.view", tripId);

    if (viewer.kind === "member") {
      const snapshot = await loadSnapshot(tripId);
      const trip = snapshotToDocument(snapshot);

      return {
        audience: "member", revision: snapshot.revision, today: todayOf(trip), trip, versions: snapshot.versions
      };
    }

    // Viewers who may not see private content read through the SQL-filtered
    // path; every viewer's trip is then built by the projection.
    const permissions = permissionsOf(viewer);
    const snapshot = permissions.has("trip.viewPrivate")
      ? await loadSnapshot(tripId)
      : await repository.getHighlightsSnapshot(tripId);

    if (!snapshot) {
      throw TripError.notFound();
    }

    const projected = projectTrip(snapshotToDocument(snapshot), permissions);

    return projected.content === "complete"
      ? { audience: "viewer", content: "complete", today: todayOf(projected.trip), trip: projected.trip }
      : { audience: "viewer", content: "shareable", today: todayOf(projected.trip), trip: projected.trip };
  }

  /**
   * A new trip from a document, with new ids. `fetched` (place id in the
   * document → when Google returned its coordinates) carries those dates over
   * to the new places, so a copy's pins expire when the original's do.
   */
  async function createFromDocument(
    viewer: Viewer,
    document: TripDocument,
    operationKey: string,
    kind: "create" | "import" | "duplicate",
    fetched: ReadonlyMap<string, string> = new Map(),
  ) {
    const { document: fresh, idMap } = remapTripIds(document, newId);
    const snapshot = documentToSnapshot(fresh);
    assertSnapshotConstraints(snapshot);
    const tripId = await repository.createFromSnapshot(snapshot, operationKey, kind, actorOf(viewer));

    await repository.keepPlaceFetches(tripId, [...fetched].flatMap(([placeId, fetchedAt]) => {
      const copy = idMap.get(placeId);

      return copy ? [{ fetchedAt, placeId: copy }] : [];
    }));

    return { tripId };
  }

  /**
   * Saves the trip as it is before a change that rewrites a lot at once, so
   * the change can be undone from Settings. Only at the revision the person
   * confirmed: if the trip moved on, the change itself would be stale too.
   */
  async function snapshotBefore(
    viewer: Viewer,
    tripId: string,
    kind: Exclude<TripSnapshotKind, "manual">,
    expectedRevision: number,
    current?: StoredTripSnapshot,
    keepSnapshotId: string | null = null,
  ) {
    const snapshot = current ?? await loadSnapshot(tripId);

    if (snapshot.revision !== expectedRevision) {
      throw TripError.stale();
    }

    await repository.saveSnapshot(tripId, {
      actorId: actorOf(viewer),
      document: withoutFetchedCoordinates(snapshotToDocument(snapshot)),
      expectedRevision,
      id: newId(),
      keepSnapshotId,
      kind,
      name: null,
    });
  }

  /** A snapshot's document, upgraded to the current Trip JSON version and checked. */
  async function loadSnapshotDocument(tripId: string, snapshotId: string) {
    const result = parseTripDocumentValue(await repository.getSnapshotDocument(tripId, snapshotId));

    if (!result.ok) {
      throw TripError.invalid("invalid_snapshot", undefined, result.issues);
    }

    return result;
  }

  async function sectionOf(viewer: Viewer, tripId: string, sectionId: string | null) {
    const model = await getTrip(viewer, tripId);
    const sections: readonly { id: string }[] = model.trip.sections;
    const section = sectionId === null ? null : sections.find((candidate) => candidate.id === sectionId) ?? null;

    return { model, section };
  }

  return {
    /** The workspace's trips with where each sits in time; a trip in progress also gets today's day. */
    async listTrips(viewer: Viewer): Promise<TripListItem[]> {
      authorizeMember(viewer, "trip.view");

      const at = now();
      const rows = (await repository.listTrips()).map((row) => ({ ...row, phase: tripPhase(row, at) }));
      const inProgress = rows.filter((row) => row.phase === "now");
      // Only today's planned day matters, so read just those dates (each trip's own "today").
      const days = await repository.listDaysOn(
        inProgress.map((row) => ({ date: localDateAt(at, row.timeZone), tripId: row.id })),
      );

      return rows.map((row) => {
        if (row.phase !== "now" || !row.startDate) {
          return { ...row, today: null };
        }

        const todayDate = localDateAt(at, row.timeZone);
        const day = days.find((candidate) => candidate.tripId === row.id && candidate.date === todayDate);

        return {
          ...row,
          today: {
            dayNumber: daysBetween(row.startDate, todayDate) + 1,
            // Only a day planned for today; otherwise the shortcut opens Travel mode, which decides.
            sectionId: day?.id ?? null,
            title: day?.title ?? null,
          },
        };
      });
    },

    getTrip,

    /** One day of a trip, shaped like the rest of the viewer's read model. */
    async getDay(viewer: Viewer, tripId: string, sectionId: string) {
      const { model, section } = await sectionOf(viewer, tripId, sectionId);

      if (!section) {
        throw TripError.notFound();
      }

      return { section, today: model.today };
    },

    /** Today's day while the trip is in progress, for Travel mode and MCP. */
    async getToday(viewer: Viewer, tripId: string) {
      const model = await getTrip(viewer, tripId);
      const sectionId = model.today.state === "during" ? model.today.sectionId : null;
      const sections: readonly { id: string }[] = model.trip.sections;

      return {
        section: sectionId ? sections.find((candidate) => candidate.id === sectionId) ?? null : null,
        today: model.today,
      };
    },

    async createTrip(
      viewer: Viewer,
      input: CreateTripRequest,
      newDayTitle: NewDayTitle,
    ) {
      authorizeMember(viewer, "trip.create");

      const window = input.travelWindow;
      const dates = window && "startDate" in window ? window : null;
      const parsed = tripDocumentSchema.safeParse({
        countries: input.countries,
        id: newId(),
        rentsCar: input.rentsCar,
        schemaVersion: TRIP_SCHEMA_VERSION,
        sections: [],
        slug: slugify(input.title),
        timeZone: input.timeZone,
        title: input.title,
        travelWindow: window,
      });

      if (!parsed.success) {
        throw TripError.invalid("invalid_trip");
      }

      const issues = validateTripDocument(parsed.data);

      if (issues.length > 0) {
        throw TripError.invalid("invalid_trip", undefined, issues);
      }

      // A trip with dates starts with one empty day per date.
      const document: TripDocument = {
        ...parsed.data,
        sections: dates
          ? eachDate(dates.startDate, dates.endDate).map((date) => sectionSchema.parse({ date, id: newId(), title: newDayTitle(date) }))
          : [],
      };

      return createFromDocument(viewer, document, input.operationKey, "create");
    },

    previewImport(viewer: Viewer, text: string): ImportPreview {
      authorizeMember(viewer, "trip.create");

      const result = parseTripDocument(text);

      return result.ok
        ? { ok: true, summary: summarizeTripDocument(result.document), upgradedFrom: result.upgradedFrom }
        : result;
    },

    /** Re-validates the file (the preview is never trusted) and creates a new trip with new ids. */
    async confirmImport(viewer: Viewer, text: string, operationKey: string) {
      authorizeMember(viewer, "trip.create");

      const result = parseTripDocument(text);

      if (!result.ok) {
        throw TripError.invalid("invalid_document", undefined, result.issues);
      }

      return createFromDocument(viewer, result.document, operationKey, "import");
    },

    /**
     * Replaces everything in an existing trip with a Trip JSON file's content
     * (title, dates, days, guides, notes, to-dos, private details); the trip
     * keeps its id and workspace. As destructive as a delete, so it needs both
     * rights, and it applies only at the revision the person confirmed. The
     * file's records get fresh ids, so a file from another trip works too.
     */
    async importIntoTrip(viewer: Viewer, tripId: string, text: string, expectedRevision: number) {
      authorize(viewer, "trip.edit", tripId);
      authorize(viewer, "trip.delete", tripId);

      const result = parseTripDocument(text);

      if (!result.ok) {
        throw TripError.invalid("invalid_document", undefined, result.issues);
      }

      const { document: fresh } = remapTripIds(result.document, newId);
      const snapshot = documentToSnapshot({ ...fresh, id: tripId });
      assertSnapshotConstraints(snapshot);
      await snapshotBefore(viewer, tripId, "before_import", expectedRevision);
      const revision = await repository.replaceFromSnapshot(tripId, expectedRevision, snapshot, actorOf(viewer));

      return { revision };
    },

    /** An independent copy: new ids, draft status, no share links, shared references kept shared. */
    async duplicateTrip(viewer: Viewer, tripId: string, input: { title: string, operationKey: string }) {
      // Copying needs to see the whole trip and to create one; it never changes the source.
      authorize(viewer, "trip.viewPrivate", tripId);
      authorizeMember(viewer, "trip.create");

      const document = snapshotToDocument(await loadSnapshot(tripId));
      const copy: TripDocument = { ...document, slug: slugify(input.title), status: "draft", title: input.title };

      return createFromDocument(viewer, copy, input.operationKey, "duplicate", await repository.placeFetchDates(tripId));
    },

    async applyChanges(viewer: Viewer, tripId: string, changeSet: TripChangeSet) {
      authorize(viewer, "trip.edit", tripId);

      const operations = toDatabaseOperations(changeSet.changes);
      const revision = await writeOperations(viewer, tripId, changeSet.expectedRevision, () => operations);
      // Coordinates saved as Google's start their 30 days now.
      const fetched = operations.flatMap((operation) => (
        operation.table === "trip_places" && operation.op !== "delete" && operation.row.coordinate_source === "google_places"
          ? [operation.op === "insert" ? operation.row.id : operation.id]
          : []
      ));

      if (fetched.length > 0) {
        await repository.markPlacesFetched(tripId, fetched);
      }

      return { revision };
    },

    /**
     * What the browser needs to draw this trip's map: the map key. Asked for
     * when a map is about to be shown, never with the page, and counted
     * against the application's caps on map loads first: past a cap the key
     * is not handed out. Members and share links are counted apart.
     */
    async openMap(viewer: Viewer, tripId: string): Promise<MapAccess> {
      authorize(viewer, "trip.view", tripId);
      await loadSnapshot(tripId);

      const access = mapAccess();

      if (!access) {
        throw new MapAccessError("not_configured");
      }

      if (!await usage.claim("map_load", mapLoadLimits(viewer))) {
        throw new MapAccessError("limit");
      }

      return access;
    },

    /**
     * Place suggestions for what a planner is typing, inside the trip's
     * countries. Editors only: every request is billed to the project.
     */
    async suggestPlaces(viewer: Viewer, tripId: string, input: PlaceSuggestRequest): Promise<PlaceSuggestion[]> {
      authorizeLookup(viewer, tripId);

      const { trip } = await loadSnapshot(tripId);

      return places.suggest({ ...input, countries: trip.countries ?? [] });
    },

    /** Where a Google place is, to put it on the trip's map. */
    async locatePlace(viewer: Viewer, tripId: string, input: PlaceLocateRequest): Promise<LocatedPlace> {
      authorizeLookup(viewer, tripId);
      await loadSnapshot(tripId);

      const located = await places.locate(input.googlePlaceId, input.sessionToken);

      if (!located) {
        throw TripError.notFound();
      }

      return located;
    },

    /**
     * Looks up what the trip names but has no location for: a place without
     * coordinates, or a record with no place (a hotel, a drive's stop, start
     * or end, a timeline entry). What to search for is read from the trip,
     * never taken from the request: a Google id it carries, else the words of
     * its Maps link, else its name and whatever says where it is. Nothing is
     * saved; the planner reviews what was found first, since a name can match
     * the wrong place.
     *
     * When the application's cap on lookups is reached part-way, the ones
     * already looked up are still answered and the others are left out (they
     * were not looked for, which is not "not found"). Only when none could be
     * looked up is the cap reported.
     */
    async findPlaces(viewer: Viewer, tripId: string, targets: PlaceFindTarget[]): Promise<FoundTarget[]> {
      authorizeLookup(viewer, tripId);

      const snapshot = await loadSnapshot(tripId);
      const country = snapshot.trip.countries?.length === 1 ? snapshot.trip.countries[0] : undefined;
      const words = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");
      // Google's region setting only leans a search towards the country, and a bare name ("Bike hire") is
      // otherwise matched near wherever the server is. Naming the trip's one country in the words fixes that.
      const countryName = country ? new Intl.DisplayNames(["en"], { type: "region" }).of(country) : undefined;
      const inCountry = (text: string) => (
        countryName && !text.toLowerCase().includes(countryName.toLowerCase()) ? `${text}, ${countryName}` : text
      );

      /** What to look the target up by; null when it is gone or already has a location. */
      const lookupOf = (target: PlaceFindTarget): { googlePlaceId?: string | null, text: string } | null => {
        switch (target.type) {
          case "place": {
            const place = snapshot.places.find((row) => row.id === target.placeId);

            return place && place.lat === null
              ? {
                googlePlaceId: place.google_place_id ?? (place.maps_url ? parseMapsUrl(place.maps_url).googlePlaceId : undefined),
                text: (place.maps_url && mapsUrlSearchText(place.maps_url)) || words(place.name, place.locality),
              }
              : null;
          }
          case "stay": {
            const stay = snapshot.accommodations.find((row) => row.id === target.accommodationId);

            return stay && !stay.place_id ? { text: words(stay.name, stay.address ?? stay.area) } : null;
          }
          case "stop": {
            const stop = snapshot.driving_stops.find((row) => row.id === target.stopId);

            return stop && !stop.place_id ? { text: stop.label } : null;
          }
          case "routeEnd": {
            const plan = snapshot.driving_plans.find((row) => row.id === target.drivingPlanId);
            const [text, placeId] = target.end === "origin"
              ? [plan?.origin_text, plan?.origin_place_id]
              : [plan?.destination_text, plan?.destination_place_id];

            return text && !placeId ? { text } : null;
          }
          default: {
            const item = snapshot.items.find((row) => row.id === target.itemId);

            return item && !snapshot.item_places.some((link) => link.item_id === item.id)
              ? { googlePlaceId: item.google_place_id, text: item.location ?? item.title }
              : null;
          }
        }
      };

      let limit: PlacesLookupError | null = null;
      const results = await Promise.all(targets.map(async (target, index): Promise<FoundTarget | null> => {
        const lookup = lookupOf(target);

        if (!lookup) {
          return { found: null, index };
        }

        try {
          // An id the trip carries can be stale or mistyped: when Google doesn't know it, the words are tried.
          const byId = lookup.googlePlaceId ? await places.locate(lookup.googlePlaceId) : null;
          const searched = byId ? null : await places.find(inCountry(lookup.text), country);

          return { found: byId ?? (searched ? await places.locate(searched) : null), index };
        } catch (error) {
          if (error instanceof PlacesLookupError && error.reason === "limit") {
            limit = error;

            return null;
          }

          throw error;
        }
      }));
      const lookedUp = results.filter((result): result is FoundTarget => result !== null);

      if (limit && !lookedUp.some((result) => result.found)) {
        throw limit as PlacesLookupError;
      }

      return lookedUp;
    },

    /**
     * Fetches again, by their Google id, the coordinates that are getting
     * old, so they never pass Google's 30-day limit while the trip is in use.
     * A place Google no longer knows loses its coordinates. Called when a
     * planner opens the map; when lookups are down nothing changes, and the
     * nightly clean-up removes what was not refreshed in time.
     */
    async refreshPlaces(viewer: Viewer, tripId: string): Promise<PlacesRefreshResult> {
      authorizeLookup(viewer, tripId);

      const stale = await repository.stalePlaces(tripId, new Date(now().getTime() - REFRESH_AFTER_MS), REFRESH_BATCH + 1);
      const batch = stale.slice(0, REFRESH_BATCH);

      if (batch.length === 0) {
        return { more: false, refreshed: 0, removed: 0 };
      }

      const located = await Promise.all(batch.map(async (place) => ({
        found: place.googlePlaceId ? await places.locate(place.googlePlaceId) : null,
        id: place.id,
      })));
      const operations = located.map(({ found, id }): TripChangeOperation => ({
        id,
        op: "update",
        row: found
          ? {
            coordinate_source: "google_places",
            google_place_id: found.googlePlaceId,
            lat: roundCoordinate(found.position.lat),
            lng: roundCoordinate(found.position.lng),
          }
          : { coordinate_source: null, lat: null, lng: null },
        table: "trip_places",
      }));

      // A place deleted since it was listed is left out.
      await writeOperations(viewer, tripId, null, (snapshot) => operations.filter((operation) => (
        "id" in operation && snapshot.places.some((place) => place.id === operation.id)
      )));

      const refreshed = located.filter((entry) => entry.found).map((entry) => entry.id);

      if (refreshed.length > 0) {
        await repository.markPlacesFetched(tripId, refreshed);
      }

      return { more: stale.length > batch.length, refreshed: refreshed.length, removed: located.length - refreshed.length };
    },

    async setTodoStatus(viewer: Viewer, tripId: string, todoId: string, status: TodoStatus): Promise<TodoStatusResult> {
      authorize(viewer, "todo.setStatus", tripId);

      return repository.setTodoStatus(tripId, todoId, status, actorOf(viewer));
    },

    async previewDateRange(
      viewer: Viewer,
      tripId: string,
      next: NextTripWindow,
      newDayTitle: NewDayTitle,
    ): Promise<DateRangePreview> {
      authorize(viewer, "trip.edit", tripId);
      assertValidWindow(next);

      const snapshot = await loadSnapshot(tripId);
      const plan = planDateRangeChange(snapshot.sections, next, { newDayTitle, newSectionId: newId });
      assertValidSnapshot(applyOperations(snapshot, dateRangeOperations(plan, next), snapshot.versions));
      const { order: _order, ...preview } = plan;

      return { ...preview, revision: snapshot.revision };
    },

    /** Applies the date change only if the trip is still at the previewed revision. */
    async confirmDateRange(
      viewer: Viewer,
      tripId: string,
      next: NextTripWindow,
      expectedRevision: number,
      newDayTitle: NewDayTitle,
    ) {
      authorize(viewer, "trip.edit", tripId);
      assertValidWindow(next);

      // The trip as it was is saved only once the new dates passed every check.
      const revision = await writeOperations(
        viewer,
        tripId,
        expectedRevision,
        (snapshot) => dateRangeOperations(planDateRangeChange(snapshot.sections, next, { newDayTitle, newSectionId: newId }), next),
        (snapshot) => snapshotBefore(viewer, tripId, "before_dates", expectedRevision, snapshot),
      );

      return { revision };
    },

    async deleteTrip(viewer: Viewer, tripId: string, expectedRevision: number) {
      authorize(viewer, "trip.delete", tripId);

      await repository.deleteTrip(tripId, expectedRevision);
    },

    /** The canonical Trip JSON, including private details. Never share links or account data. */
    async exportTrip(viewer: Viewer, tripId: string) {
      authorize(viewer, "trip.export.full", tripId);

      const document = snapshotToDocument(await loadSnapshot(tripId));

      return { document, filename: `${document.slug}.trip.json` };
    },

    /** The trip's saved versions, newest first. They hold private details, so editors who may see those. */
    async listSnapshots(viewer: Viewer, tripId: string): Promise<TripSnapshotListItem[]> {
      authorizeSnapshots(viewer, tripId);
      const actor = actorOf(viewer);

      return (await repository.listSnapshots(tripId)).map(({
        createdAt, createdBy, id, kind, name
      }) => ({
        byYou: createdBy !== null && createdBy === actor, createdAt, id, kind, name,
      }));
    },

    /** Saves the trip as it is now. A concurrent edit just means the newer version is saved. */
    async saveSnapshot(viewer: Viewer, tripId: string, input: { name?: string }) {
      authorizeSnapshots(viewer, tripId);
      const id = newId();

      for (let attempt = 0; ; attempt += 1) {
        const snapshot = await loadSnapshot(tripId);

        try {
          await repository.saveSnapshot(tripId, {
            actorId: actorOf(viewer),
            document: withoutFetchedCoordinates(snapshotToDocument(snapshot)),
            expectedRevision: snapshot.revision,
            id,
            keepSnapshotId: null,
            kind: "manual",
            name: input.name?.trim() || null,
          });

          return { id };
        } catch (error) {
          if (attempt === 0 && isStaleRevision(error)) {
            continue;
          }

          throw error;
        }
      }
    },

    async deleteSnapshot(viewer: Viewer, tripId: string, snapshotId: string) {
      authorizeSnapshots(viewer, tripId);
      await repository.deleteSnapshot(tripId, snapshotId);
    },

    /** What restoring would bring back, next to the trip as it is now. */
    async previewRestore(viewer: Viewer, tripId: string, snapshotId: string): Promise<RestorePreview> {
      authorizeRestore(viewer, tripId);

      const { document, upgradedFrom } = await loadSnapshotDocument(tripId, snapshotId);
      const current = await loadSnapshot(tripId);

      return {
        current: summarizeTripDocument(snapshotToDocument(current)),
        revision: current.revision,
        snapshot: summarizeTripDocument(document),
        upgradedFrom,
      };
    },

    /**
     * Replaces everything in the trip with a saved version, only at the
     * revision the person confirmed. Records keep their ids (so links to days
     * still work), to-do ticks stay as they are now, and the trip as it was is
     * saved first, so a restore can itself be undone.
     */
    async restoreSnapshot(viewer: Viewer, tripId: string, snapshotId: string, expectedRevision: number) {
      authorizeRestore(viewer, tripId);

      const { document } = await loadSnapshotDocument(tripId, snapshotId);
      const current = await loadSnapshot(tripId);

      if (current.revision !== expectedRevision) {
        throw TripError.stale();
      }

      const restored = withCurrentTicks(documentToSnapshot({ ...document, id: tripId }), current);
      // Every check before the trip as it is gets saved, so a refused restore leaves no snapshot behind.
      assertValidSnapshot(restored);
      // The restored snapshot stays: the one saved now never pushes it out of the automatic ten.
      await snapshotBefore(viewer, tripId, "before_restore", expectedRevision, current, snapshotId);
      const revision = await repository.replaceFromSnapshot(tripId, expectedRevision, restored, actorOf(viewer));

      return { revision };
    },

    /**
     * What a share-link viewer downloads: the trip exactly as they see it
     * (through the same projection as their pages, so a Highlights file holds
     * no private content), in an envelope import refuses. It names neither the
     * level nor that anything was left out.
     */
    async exportForViewer(viewer: Viewer, tripId: string) {
      const { trip } = await getTrip(viewer, tripId);

      return {
        document: { format: VIEWER_SNAPSHOT_FORMAT, schemaVersion: TRIP_SCHEMA_VERSION, trip },
        filename: `${trip.slug}.shared-trip.json`,
      };
    },
  };
}

function assertValidWindow(next: NextTripWindow) {
  if (!next || !("startDate" in next)) {
    return;
  }

  const issues = validateTripDocument(tripDocumentSchema.parse({
    id: "00000000-0000-4000-8000-000000000000",
    schemaVersion: TRIP_SCHEMA_VERSION,
    slug: "check",
    title: "check",
    travelWindow: next,
  }));

  if (issues.length > 0) {
    throw TripError.invalid("invalid_window", issues[0].path, issues);
  }
}

export type TripService = ReturnType<typeof createTripService>;

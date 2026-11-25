import "server-only";

import { authorize, authorizeMember } from "@/features/access/authorize";
import { actorOf, permissionsOf } from "@/features/access/viewer";

import { daysBetween, eachDate } from "@/utils/calendar-dates";

import { resolveTripDay } from "../domain/current-day";
import { planDateRangeChange } from "../domain/date-range";
import { localDateAt } from "../domain/local-time";
import { VIEWER_SNAPSHOT_FORMAT, parseTripDocument, parseTripDocumentValue } from "../domain/parse-trip-document";
import { projectTrip } from "../domain/project-trip";
import { remapTripIds } from "../domain/remap-ids";
import { slugify } from "../domain/slug";
import { summarizeTripDocument } from "../domain/summary";
import { tripPhase } from "../domain/trip-list";
import { validateTripDocument } from "../domain/validate-trip-document";
import { TRIP_SCHEMA_VERSION, sectionSchema, tripDocumentSchema } from "../schema/trip-document";

import { TripError } from "./errors";
import { applyOperations } from "./persistence/apply-operations";
import { toDatabaseOperations } from "./persistence/change-columns";
import { dateRangeOperations } from "./persistence/date-range-operations";
import { documentToSnapshot, snapshotToDocument } from "./persistence/document-snapshot";
import { assertSnapshotConstraints } from "./persistence/snapshot-constraints";

import type { TripChangeOperation, TripSnapshot } from "./persistence/trip-snapshot";
import type { StoredTripSnapshot, TripsRepository } from "./repository";
import type { NextTripWindow } from "../domain/date-range";
import type { CreateTripRequest } from "../schema/requests";
import type { TripChangeSet } from "../schema/trip-changes";
import type { TodoStatus, TripDocument, TripTravelWindow } from "../schema/trip-document";
import type {
  DateRangePreview,
  ImportPreview,
  TodoStatusResult,
  TripListItem,
  TripReadModel,
} from "../types";
import type { Viewer } from "@/features/access/viewer";

type TripServiceDependencies = {
  /** Scoped to the viewer's workspace (see `server/context.ts`). */
  repository: TripsRepository,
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

/** Only a moved-on trip revision is worth a retry; other conflicts would fail the same way again. */
const isStaleRevision = (error: unknown) => error instanceof TripError && error.details?.code === "stale";

/**
 * Every trip use-case. Route handlers and (later) MCP tools call only this.
 * Each method authorises the viewer before touching data; validation,
 * projection and transactions live here and in the database functions, never
 * in UI code.
 */
export function createTripService({
  newId = () => globalThis.crypto.randomUUID(),
  now = () => new Date(),
  repository,
}: TripServiceDependencies) {
  async function loadSnapshot(tripId: string): Promise<StoredTripSnapshot> {
    const snapshot = await repository.getSnapshot(tripId);

    if (!snapshot) {
      throw TripError.notFound();
    }

    return snapshot;
  }

  function todayOf(trip: {
    timeZone: string,
    travelWindow?: TripTravelWindow,
    sections: readonly { id: string, date?: string }[]
  }) {
    const window = trip.travelWindow && "startDate" in trip.travelWindow ? trip.travelWindow : null;

    return resolveTripDay({
      endDate: window?.endDate ?? null,
      sections: trip.sections.map((section) => ({ date: section.date ?? null, id: section.id })),
      startDate: window?.startDate ?? null,
      timeZone: trip.timeZone,
    }, now());
  }

  /**
   * Validates `build(snapshot)` against the current trip, then writes it at
   * the revision it was validated against. With `expectedRevision` null (a
   * single-record edit), a concurrent write retries once on a fresh read;
   * otherwise a changed trip is stale.
   */
  async function writeOperations(
    viewer: Viewer,
    tripId: string,
    expectedRevision: number | null,
    build: (snapshot: StoredTripSnapshot) => TripChangeOperation[],
  ): Promise<number> {
    for (let attempt = 0; ; attempt += 1) {
      const snapshot = await loadSnapshot(tripId);

      if (expectedRevision !== null && snapshot.revision !== expectedRevision) {
        throw TripError.stale();
      }

      const operations = build(snapshot);
      assertValidSnapshot(applyOperations(snapshot, operations, snapshot.versions));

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

  async function createFromDocument(
    viewer: Viewer,
    document: TripDocument,
    operationKey: string,
    kind: "create" | "import" | "duplicate",
  ) {
    const { document: fresh } = remapTripIds(document, newId);
    const snapshot = documentToSnapshot(fresh);
    assertSnapshotConstraints(snapshot);
    const tripId = await repository.createFromSnapshot(snapshot, operationKey, kind, actorOf(viewer));

    return { tripId };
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

      return createFromDocument(viewer, copy, input.operationKey, "duplicate");
    },

    async applyChanges(viewer: Viewer, tripId: string, changeSet: TripChangeSet) {
      authorize(viewer, "trip.edit", tripId);

      const operations = toDatabaseOperations(changeSet.changes);
      const revision = await writeOperations(viewer, tripId, changeSet.expectedRevision, () => operations);

      return { revision };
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

      const revision = await writeOperations(viewer, tripId, expectedRevision, (snapshot) =>
        dateRangeOperations(planDateRangeChange(snapshot.sections, next, { newDayTitle, newSectionId: newId }), next));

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

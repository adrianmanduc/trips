import { describe, expect, it, vi } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import richTripV3 from "../fixtures/rich-trip.v3.json";
import { tripDocumentSchema } from "../schema/trip-document";

import { MapAccessError, TripError } from "./errors";
import { documentToSnapshot } from "./persistence/document-snapshot";
import { PlacesLookupError } from "./places-lookup";
import { USAGE_LIMITS } from "./usage";
import { createTripService } from "./use-cases";

import type { TripSnapshot } from "./persistence/trip-snapshot";
import type { StoredTripSnapshot, TripsRepository } from "./repository";
import type { Viewer } from "@/features/access/viewer";

vi.mock("server-only", () => ({}));

const document = tripDocumentSchema.parse(richTripDocument);
const workspaceId = "0a000000-0000-4000-8000-000000000000";
const userId = "11111111-1111-4111-8111-111111111111";
const member: Viewer = { kind: "member", role: "owner", userId, workspaceId };
const highlights: Viewer = {
  accessLevel: "highlights", kind: "link", linkId: "link", tripId: document.id, workspaceId
};
const full: Viewer = {
  accessLevel: "full", kind: "link", linkId: "link", tripId: document.id, workspaceId
};
const title = (date: string) => `Day ${date}`;

/** An in-memory repository holding one trip at revision 5, and the snapshots saved of it. */
function fakeRepository(overrides: Partial<TripsRepository> = {}) {
  const snapshot: StoredTripSnapshot = { ...documentToSnapshot(document), revision: 5, versions: {} };
  const created: { snapshot: TripSnapshot, kind: string }[] = [];
  const saved: { id: string, kind: string, name: string | null, document: unknown, expectedRevision: number }[] = [];

  const repository = {
    applyChanges: vi.fn(async () => 6),
    createFromSnapshot: vi.fn(async (value: TripSnapshot, _key: string, kind: string) => {
      created.push({ kind, snapshot: value });
      return value.trip.id;
    }),
    deleteSnapshot: vi.fn(async () => undefined),
    deleteTrip: vi.fn(async () => undefined),
    getSnapshotDocument: vi.fn(async (_tripId: string, snapshotId: string) =>
      saved.find((entry) => entry.id === snapshotId)?.document ?? richTripDocument),
    listSnapshots: vi.fn(async () => [
      {
        createdAt: "2030-01-01T00:00:00Z", createdBy: userId, id: "s1", kind: "manual" as const, name: "Mine", tripRevision: 4
      },
      {
        createdAt: "2030-01-01T00:00:00Z", createdBy: null, id: "s2", kind: "manual" as const, name: null, tripRevision: 3
      },
    ]),
    replaceFromSnapshot: vi.fn(async () => 6),
    saveSnapshot: vi.fn(async (_tripId: string, input: (typeof saved)[number]) => {
      saved.push(input);
    }),
    getHighlightsSnapshot: vi.fn(async () => documentToSnapshot(document)),
    getSnapshot: vi.fn(async (tripId: string) => (tripId === document.id ? snapshot : null)),
    listTrips: vi.fn(async () => []),
    keepPlaceFetches: vi.fn(async () => undefined),
    markPlacesFetched: vi.fn(async () => undefined),
    placeFetchDates: vi.fn(async () => new Map<string, string>()),
    mutableColumns: vi.fn(async () => null),
    stalePlaces: vi.fn(async () => [] as { id: string, googlePlaceId: string | null }[]),
    setTodoStatus: vi.fn(async () => ({ completedAt: null, id: ids.visaTodo, status: "open" as const, version: 2 })),
    ...overrides,
  } as unknown as TripsRepository;

  return { created, repository, saved, snapshot };
}

function sequentialIds() {
  let counter = 0;
  return () => `30000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
}

describe("trip service", () => {
  it("gives members the whole trip with revision and today", async () => {
    const { repository } = fakeRepository();
    const service = createTripService({ now: () => new Date("2030-03-01T20:00:00Z"), repository });

    const model = await service.getTrip(member, document.id);

    expect(model).toMatchObject({ audience: "member", revision: 5, today: { sectionId: ids.day2, state: "during" } });
  });

  it("serves Highlights viewers from the filtered read path, projected again", async () => {
    const { repository } = fakeRepository();
    const service = createTripService({ repository });

    const model = await service.getTrip(highlights, document.id);

    expect(model).toMatchObject({ audience: "viewer", content: "shareable" });
    expect(repository.getSnapshot).not.toHaveBeenCalled();
    expect(JSON.stringify(model)).not.toContain("SENTINEL");
  });

  it("gives Full trip viewers private content but no revision", async () => {
    const { repository } = fakeRepository();
    const model = await createTripService({ repository }).getTrip(full, document.id);

    expect(model).toMatchObject({ audience: "viewer", content: "complete" });
    expect(JSON.stringify(model)).toContain("SENTINEL-PRICE");
    expect(model).not.toHaveProperty("revision");
  });

  it("hands a viewer a download of exactly what they see, which import refuses and which names no level", async () => {
    const { repository } = fakeRepository();
    const service = createTripService({ repository });

    const shareable = await service.exportForViewer(highlights, document.id);
    const complete = await service.exportForViewer(full, document.id);
    const file = JSON.stringify(shareable.document);

    expect(shareable.document).toMatchObject({ format: "trip-share", schemaVersion: document.schemaVersion });
    expect(shareable.filename).toBe(`${document.slug}.shared-trip.json`);
    expect(file).not.toContain("SENTINEL");
    expect(file).not.toMatch(/highlights|shareable|"full"/i);
    expect(JSON.stringify(complete.document)).toContain("SENTINEL-PRICE");
    expect(service.previewImport(member, file)).toMatchObject({ ok: false });
  });

  it("hides other trips from link viewers", async () => {
    const { repository } = fakeRepository();

    await expect(createTripService({ repository }).getTrip(full, "99999999-0000-4000-8000-000000000000"))
      .rejects.toMatchObject({ reason: "not_found" });
  });

  it.each([
    ["apply changes", (service: ReturnType<typeof createTripService>, viewer: Viewer) =>
      service.applyChanges(viewer, document.id, { changes: [], expectedRevision: null })],
    ["tick a to-do", (service: ReturnType<typeof createTripService>, viewer: Viewer) =>
      service.setTodoStatus(viewer, document.id, ids.visaTodo, "done")],
    ["delete the trip", (service: ReturnType<typeof createTripService>, viewer: Viewer) =>
      service.deleteTrip(viewer, document.id, 5)],
    ["export the trip", (service: ReturnType<typeof createTripService>, viewer: Viewer) =>
      service.exportTrip(viewer, document.id)],
    ["list trips", (service: ReturnType<typeof createTripService>, viewer: Viewer) => service.listTrips(viewer)],
  ])("never lets a link viewer %s", async (_label, action) => {
    const { repository } = fakeRepository();
    const service = createTripService({ repository });

    await expect(action(service, full)).rejects.toMatchObject({ reason: "forbidden" });
  });

  it("imports with fresh ids and keeps the file's content", async () => {
    const { created, repository } = fakeRepository();
    const service = createTripService({ newId: sequentialIds(), repository });

    const { tripId } = await service.confirmImport(member, JSON.stringify(richTripDocument), "40000000-0000-4000-8000-000000000001");

    expect(tripId).not.toBe(document.id);
    expect(created[0].kind).toBe("import");
    expect(JSON.stringify(created[0].snapshot)).not.toContain(ids.lodge);
    expect(created[0].snapshot.sections.filter((section) => section.accommodation_id === created[0].snapshot.accommodations[0].id))
      .toHaveLength(3);
  });

  it("refuses an invalid file at confirm time with issues and creates nothing", async () => {
    const { repository } = fakeRepository();

    await expect(createTripService({ repository }).confirmImport(member, "{}", "40000000-0000-4000-8000-000000000001"))
      .rejects.toMatchObject({ details: { code: "invalid_document", issues: [{ code: "missing_version" }] }, kind: "invalid" });
    expect(repository.createFromSnapshot).not.toHaveBeenCalled();
  });

  it("duplicates as an independent draft with the new title", async () => {
    const { created, repository } = fakeRepository();
    const service = createTripService({ newId: sequentialIds(), repository });

    await service.duplicateTrip(member, document.id, { operationKey: "40000000-0000-4000-8000-000000000002", title: "Coast and Lakes copy" });

    expect(created[0].snapshot.trip).toMatchObject({ slug: "coast-and-lakes-copy", status: "draft", title: "Coast and Lakes copy" });
    expect(created[0].snapshot.trip.id).not.toBe(document.id);
    expect(created[0].snapshot.todos.find((todo) => todo.title === "Book the flights")?.status).toBe("done");
  });

  it("gives a copy's places the dates Google returned the original's coordinates", async () => {
    const fetched = new Map([[ids.cafeA, "2030-01-02T00:00:00Z"], ["10000000-0000-4000-8000-000000009999", "2030-01-03T00:00:00Z"]]);
    const { created, repository } = fakeRepository({ placeFetchDates: vi.fn(async () => fetched) });

    await createTripService({ newId: sequentialIds(), repository })
      .duplicateTrip(member, document.id, { operationKey: "40000000-0000-4000-8000-000000000002", title: "Copy" });

    const copyOfCafe = created[0].snapshot.places.find((place) => place.name === "Blue Door Cafe")?.id;

    expect(repository.placeFetchDates).toHaveBeenCalledWith(document.id);
    // Only places the copy has; the copy's own ids.
    expect(repository.keepPlaceFetches).toHaveBeenCalledWith(created[0].snapshot.trip.id, [{ fetchedAt: "2030-01-02T00:00:00Z", placeId: copyOfCafe }]);
  });

  it("gives an imported file's places no fetch dates: their age is unknown", async () => {
    const { repository } = fakeRepository();

    await createTripService({ newId: sequentialIds(), repository }).confirmImport(member, JSON.stringify(richTripDocument), "40000000-0000-4000-8000-000000000003");

    expect(repository.placeFetchDates).not.toHaveBeenCalled();
    expect(repository.keepPlaceFetches).toHaveBeenCalledWith(expect.any(String), []);
  });

  it("creates a dated trip with one empty day per date", async () => {
    const { created, repository } = fakeRepository();
    const service = createTripService({ newId: sequentialIds(), repository });

    await service.createTrip(member, {
      operationKey: "40000000-0000-4000-8000-000000000003",
      title: "Weekend",
      travelWindow: { endDate: "2030-05-03", startDate: "2030-05-01" },
    }, title);

    expect(created[0].snapshot.sections.map((section) => [section.date, section.title])).toEqual([
      ["2030-05-01", "Day 2030-05-01"], ["2030-05-02", "Day 2030-05-02"], ["2030-05-03", "Day 2030-05-03"],
    ]);
  });

  it("rejects a date change confirmed against an old revision", async () => {
    const { repository } = fakeRepository();
    const service = createTripService({ repository });

    await expect(service.confirmDateRange(member, document.id, { endDate: "2030-03-04", startDate: "2030-03-02" }, 4, title))
      .rejects.toEqual(TripError.stale());
    expect(repository.applyChanges).not.toHaveBeenCalled();
  });

  it("applies a confirmed date change at the previewed revision, saving the trip as it was first", async () => {
    const { repository, saved } = fakeRepository();
    const service = createTripService({ newId: sequentialIds(), repository });

    const preview = await service.previewDateRange(member, document.id, { endDate: "2030-03-04", startDate: "2030-03-02" }, title);
    await service.confirmDateRange(member, document.id, { endDate: "2030-03-04", startDate: "2030-03-02" }, preview.revision, title);

    expect(preview).toMatchObject({ revision: 5, unscheduledDays: [{ sectionId: ids.day1 }] });
    expect(repository.applyChanges).toHaveBeenCalledWith(document.id, 5, expect.any(Array), userId);
    expect(saved).toEqual([expect.objectContaining({ expectedRevision: 5, kind: "before_dates", name: null })]);
    expect(saved[0].document).toMatchObject({ id: document.id, travelWindow: document.travelWindow });
  });

  it("saves the trip before importing a file over it, and nothing at a stale revision", async () => {
    const { repository, saved } = fakeRepository();
    const service = createTripService({ newId: sequentialIds(), repository });

    await expect(service.importIntoTrip(member, document.id, JSON.stringify(richTripDocument), 4)).rejects.toEqual(TripError.stale());
    expect(saved).toEqual([]);

    await service.importIntoTrip(member, document.id, JSON.stringify(richTripDocument), 5);

    expect(saved).toEqual([expect.objectContaining({ expectedRevision: 5, kind: "before_import" })]);
    expect(vi.mocked(repository.saveSnapshot).mock.invocationCallOrder[0])
      .toBeLessThan(vi.mocked(repository.replaceFromSnapshot).mock.invocationCallOrder[0]);
  });

  describe("snapshots", () => {
    it("lists saved versions, saying which the viewer saved, without ids of people", async () => {
      const { repository } = fakeRepository();

      const list = await createTripService({ repository }).listSnapshots(member, document.id);

      expect(list).toEqual([
        {
          byYou: true, createdAt: "2030-01-01T00:00:00Z", id: "s1", kind: "manual", name: "Mine"
        },
        {
          byYou: false, createdAt: "2030-01-01T00:00:00Z", id: "s2", kind: "manual", name: null
        },
      ]);
    });

    it("saves the trip as it is now, with a trimmed name or none", async () => {
      const { repository, saved } = fakeRepository();
      const service = createTripService({ newId: sequentialIds(), repository });

      await service.saveSnapshot(member, document.id, { name: "  Before reshuffling  " });
      await service.saveSnapshot(member, document.id, { name: "   " });

      expect(saved.map(({ expectedRevision, kind, name }) => ({ expectedRevision, kind, name }))).toEqual([
        { expectedRevision: 5, kind: "manual", name: "Before reshuffling" },
        { expectedRevision: 5, kind: "manual", name: null },
      ]);
      expect(JSON.stringify(saved[0].document)).toContain("SENTINEL-PRICE");
    });

    it("saves the newer version when someone edits meanwhile", async () => {
      const saveSnapshot = vi.fn()
        .mockRejectedValueOnce(TripError.stale())
        .mockResolvedValueOnce(undefined);
      const { repository } = fakeRepository({ saveSnapshot });

      await createTripService({ repository }).saveSnapshot(member, document.id, {});

      expect(saveSnapshot).toHaveBeenCalledTimes(2);
    });

    it.each([
      ["list snapshots", (service: ReturnType<typeof createTripService>, viewer: Viewer) => service.listSnapshots(viewer, document.id)],
      ["save a snapshot", (service: ReturnType<typeof createTripService>, viewer: Viewer) => service.saveSnapshot(viewer, document.id, {})],
      ["delete a snapshot", (service: ReturnType<typeof createTripService>, viewer: Viewer) => service.deleteSnapshot(viewer, document.id, "s1")],
      ["preview a restore", (service: ReturnType<typeof createTripService>, viewer: Viewer) => service.previewRestore(viewer, document.id, "s1")],
      ["restore", (service: ReturnType<typeof createTripService>, viewer: Viewer) => service.restoreSnapshot(viewer, document.id, "s1", 5)],
    ])("never lets a link viewer %s", async (_label, action) => {
      const { repository } = fakeRepository();
      const service = createTripService({ repository });

      for (const viewer of [full, highlights]) {
        await expect(action(service, viewer)).rejects.toMatchObject({ reason: "forbidden" });
      }

      expect(repository.listSnapshots).not.toHaveBeenCalled();
      expect(repository.getSnapshotDocument).not.toHaveBeenCalled();
    });

    it("previews a restore against the trip as it is now", async () => {
      const older = { ...richTripDocument, title: "Older plan", todos: [] };
      const { repository } = fakeRepository({ getSnapshotDocument: vi.fn(async () => older) });

      const preview = await createTripService({ repository }).previewRestore(member, document.id, "s1");

      expect(preview).toMatchObject({
        current: { title: document.title, todos: 3 }, revision: 5, snapshot: { title: "Older plan", todos: 0 }, upgradedFrom: null,
      });
    });

    it("restores with the same ids, today's ticks, and the trip as it was saved first", async () => {
      // The snapshot has the done to-do open again and the open visa to-do done.
      const older = {
        ...richTripDocument,
        title: "Older plan",
        todos: document.todos.map((todo) => (todo.id === ids.visaTodo
          ? { ...todo, completedAt: "2029-12-01T00:00:00Z", status: "done" }
          : todo.id === ids.doneTodo ? { ...todo, completedAt: undefined, status: "open" } : todo)),
      };
      const { repository, saved } = fakeRepository({ getSnapshotDocument: vi.fn(async () => older) });

      const result = await createTripService({ newId: sequentialIds(), repository }).restoreSnapshot(member, document.id, "s1", 5);

      expect(result).toEqual({ revision: 6 });
      expect(saved).toEqual([expect.objectContaining({ expectedRevision: 5, kind: "before_restore" })]);
      expect(saved[0].document).toMatchObject({ title: document.title });

      const [tripId, revision, restored, actor] = vi.mocked(repository.replaceFromSnapshot).mock.calls[0];
      expect([tripId, revision, actor]).toEqual([document.id, 5, userId]);
      expect(restored.trip).toMatchObject({ id: document.id, title: "Older plan" });
      expect(restored.sections.map((section) => section.id)).toEqual(document.sections.map((section) => section.id));
      expect(Object.fromEntries(restored.todos.map((todo) => [todo.id, todo.status]))).toEqual({
        [ids.dayTodo]: "open", [ids.doneTodo]: "done", [ids.visaTodo]: "open",
      });
    });

    it("restores an older Trip JSON version through the upgrade steps", async () => {
      const { repository } = fakeRepository({ getSnapshotDocument: vi.fn(async () => richTripV3) });
      const service = createTripService({ newId: sequentialIds(), repository });

      expect(await service.previewRestore(member, document.id, "s1")).toMatchObject({ upgradedFrom: 3 });
      await service.restoreSnapshot(member, document.id, "s1", 5);

      expect(repository.replaceFromSnapshot).toHaveBeenCalledTimes(1);
    });

    it("restores nothing at a stale revision or from a broken snapshot", async () => {
      const { repository, saved } = fakeRepository();
      const service = createTripService({ repository });

      await expect(service.restoreSnapshot(member, document.id, "s1", 4)).rejects.toEqual(TripError.stale());

      vi.mocked(repository.getSnapshotDocument).mockResolvedValueOnce({ schemaVersion: 4 });
      await expect(service.restoreSnapshot(member, document.id, "s1", 5))
        .rejects.toMatchObject({ details: { code: "invalid_snapshot" }, kind: "invalid" });

      expect(saved).toEqual([]);
      expect(repository.replaceFromSnapshot).not.toHaveBeenCalled();
    });

    it("undoing an import keeps today's ticks by matching to-dos by title, each tick used once", async () => {
      // Importing gave every to-do a new id: the snapshot from before it shares titles only.
      const older = {
        ...richTripDocument,
        todos: [
          ...document.todos.map((todo) => ({ ...todo, completedAt: undefined, id: todo.id.replace(/^1/, "7"), status: "open" as const })),
          // A second to-do with the done one's title gets no tick of its own.
          { id: "70000000-0000-4000-8000-000000000099", title: "  BOOK the flights " },
        ],
      };
      const { repository } = fakeRepository({ getSnapshotDocument: vi.fn(async () => older) });

      await createTripService({ newId: sequentialIds(), repository }).restoreSnapshot(member, document.id, "s1", 5);

      const restored = vi.mocked(repository.replaceFromSnapshot).mock.calls[0][2];
      expect(Object.fromEntries(restored.todos.map((todo) => [todo.title.trim(), todo.status]))).toEqual({
        "Apply for the visa": "open", "BOOK the flights": "open", "Book the flights": "done", "Confirm the boat time": "open",
      });
    });

    it("never lets the snapshot saved before a restore push out the one being restored", async () => {
      const { repository, saved } = fakeRepository();

      await createTripService({ newId: sequentialIds(), repository }).restoreSnapshot(member, document.id, "s1", 5);

      expect(saved).toEqual([expect.objectContaining({ keepSnapshotId: "s1", kind: "before_restore" })]);
    });
  });

  it("rejects an impossible new window", async () => {
    const { repository } = fakeRepository();

    await expect(createTripService({ repository }).previewDateRange(member, document.id, { endDate: "2030-02-30", startDate: "2030-02-01" }, title))
      .rejects.toMatchObject({ details: { code: "invalid_window" } });
  });

  it("exports canonical Trip JSON with private details and a file name", async () => {
    const { repository } = fakeRepository();
    const { document: exported, filename } = await createTripService({ repository }).exportTrip(member, document.id);

    expect(filename).toBe("coast-and-lakes.trip.json");
    expect(exported).toEqual(document);
  });

  it("writes a valid change set at the revision it was checked against", async () => {
    const { repository } = fakeRepository();
    const service = createTripService({ repository });

    await expect(service.applyChanges(member, document.id, {
      changes: [{ entity: "place", fields: { name: "Harbour view" }, id: ids.cafeA, op: "update" }],
      expectedRevision: null,
    })).resolves.toEqual({ revision: 6 });
    expect(repository.applyChanges).toHaveBeenCalledWith(document.id, 5, [
      {
        expectedVersion: undefined, id: ids.cafeA, op: "update", row: { name: "Harbour view" }, table: "trip_places"
      },
    ], userId);
  });

  it("refuses a change set that would leave an invalid trip, before writing", async () => {
    const { repository } = fakeRepository();
    const service = createTripService({ repository });

    // A dated day outside the trip's dates fails Trip JSON validation.
    await expect(service.applyChanges(member, document.id, {
      changes: [{ entity: "section", fields: { date: "2031-01-01" }, id: ids.day1, op: "update" }],
      expectedRevision: 5,
    })).rejects.toMatchObject({
      details: { code: "invalid_trip", issues: expect.arrayContaining([{ code: "date_outside_window", path: "sections[1].date" }]) },
      kind: "invalid",
    });
    expect(repository.applyChanges).not.toHaveBeenCalled();
  });

  it("refuses an update of a record the trip does not have", async () => {
    const { repository } = fakeRepository();

    await expect(createTripService({ repository }).applyChanges(member, document.id, {
      changes: [{ entity: "place", fields: { name: "Elsewhere" }, id: "99999999-0000-4000-8000-000000000001", op: "update" }],
      expectedRevision: null,
    })).rejects.toEqual(TripError.notFound());
  });

  it("rejects a change set built from an old revision", async () => {
    const { repository } = fakeRepository();

    await expect(createTripService({ repository }).applyChanges(member, document.id, {
      changes: [{ entity: "place", fields: { name: "Harbour view" }, id: ids.cafeA, op: "update" }],
      expectedRevision: 4,
    })).rejects.toEqual(TripError.stale());
  });

  it("retries a single-record edit once when another write got in first", async () => {
    const applyChanges = vi.fn()
      .mockRejectedValueOnce(TripError.stale())
      .mockResolvedValueOnce(7);
    const { repository } = fakeRepository({ applyChanges });

    await expect(createTripService({ repository }).applyChanges(member, document.id, {
      changes: [{ entity: "place", fields: { name: "Harbour view" }, id: ids.cafeA, op: "update" }],
      expectedRevision: null,
    })).resolves.toEqual({ revision: 7 });
    expect(applyChanges).toHaveBeenCalledTimes(2);
  });

  describe("the map key", () => {
    const access = { google: { apiKey: "browser-key", mapId: "map" }, provider: "google" as const };

    function maps(allowed = true) {
      const usage = { claim: vi.fn(async () => allowed) };

      return { service: createTripService({ mapAccess: () => access, repository: fakeRepository().repository, usage }), usage };
    }

    it("is handed to a member after the load is counted for their workspace and the project", async () => {
      const { service, usage } = maps();

      expect(await service.openMap(member, document.id)).toEqual(access);
      expect(usage.claim).toHaveBeenCalledWith("map_load", [
        { limit: USAGE_LIMITS.mapLoadMember.workspacePerDay, period: "day", scope: `workspace:${workspaceId}` },
        { limit: USAGE_LIMITS.mapLoad.projectPerMonth, period: "month", scope: "project" },
      ]);
    });

    it("counts a share link's load apart: for the link, for all links and for the project", async () => {
      const { service, usage } = maps();

      expect(await service.openMap(highlights, document.id)).toEqual(access);
      expect(usage.claim).toHaveBeenCalledWith("map_load", [
        { limit: USAGE_LIMITS.mapLoadLink.linkPerDay, period: "day", scope: "link:link" },
        { limit: USAGE_LIMITS.mapLoadLink.allLinksPerDay, period: "day", scope: "links" },
        { limit: USAGE_LIMITS.mapLoad.projectPerMonth, period: "month", scope: "project" },
      ]);
    });

    it("is withheld once a cap is reached", async () => {
      await expect(maps(false).service.openMap(member, document.id)).rejects.toEqual(new MapAccessError("limit"));
    });

    it("is withheld, and nothing counted, for another trip, when maps are off, and when no meter is wired", async () => {
      const { service, usage } = maps();

      await expect(service.openMap(full, "99999999-0000-4000-8000-000000000000")).rejects.toThrow();
      expect(usage.claim).not.toHaveBeenCalled();

      await expect(createTripService({ repository: fakeRepository().repository, usage }).openMap(member, document.id))
        .rejects.toEqual(new MapAccessError("not_configured"));
      expect(usage.claim).not.toHaveBeenCalled();

      // Without a meter nothing billed is let through uncounted.
      await expect(createTripService({ mapAccess: () => access, repository: fakeRepository().repository }).openMap(member, document.id))
        .rejects.toEqual(new MapAccessError("limit"));
    });

    it("keeps a month of loads at every cap inside Google's free allowances", () => {
      const days = 31;

      expect((USAGE_LIMITS.mapLoadMember.workspacePerDay + USAGE_LIMITS.mapLoadLink.allLinksPerDay) * days).toBeLessThan(10_000);
      expect(USAGE_LIMITS.mapLoadLink.linkPerDay).toBeLessThanOrEqual(USAGE_LIMITS.mapLoadLink.allLinksPerDay);
      expect(USAGE_LIMITS.mapLoad.projectPerMonth).toBeLessThan(10_000);
      expect(USAGE_LIMITS.placeLocate.projectPerMonth).toBeLessThan(10_000);
      expect(USAGE_LIMITS.placeSuggest.projectPerMonth).toBeLessThan(10_000);
    });
  });

  describe("place lookups", () => {
    const googleId = "ChIJtestPlaceId0001";
    const located = { address: "1 Lake Road", googlePlaceId: googleId, position: { lat: -44.7, lng: 169.1 } };
    const sessionToken = "40000000-0000-4000-8000-000000000001";

    const cafe = (placeId: string) => ({ placeId, type: "place" as const });

    function lookups() {
      const places = {
        find: vi.fn(async () => googleId as string | null),
        locate: vi.fn(async () => located as typeof located | null),
        suggest: vi.fn(async () => [{ googlePlaceId: googleId, name: "Blue Door Cafe" }]),
      };

      return { places, service: createTripService({ places, repository: fakeRepository().repository }) };
    }

    it("suggests places inside the trip's countries, to editors only", async () => {
      const { places, service } = lookups();

      expect(await service.suggestPlaces(member, document.id, { sessionToken, text: "blue door" })).toEqual([
        { googlePlaceId: googleId, name: "Blue Door Cafe" },
      ]);
      expect(places.suggest).toHaveBeenCalledWith({ countries: document.countries, sessionToken, text: "blue door" });

      for (const viewer of [full, highlights]) {
        await expect(service.suggestPlaces(viewer, document.id, { sessionToken, text: "blue door" })).rejects.toThrow();
        await expect(service.locatePlace(viewer, document.id, { googlePlaceId: googleId })).rejects.toThrow();
        await expect(service.findPlaces(viewer, document.id, [cafe(ids.cafeA)])).rejects.toThrow();
      }

      expect(places.suggest).toHaveBeenCalledTimes(1);
      expect(places.locate).not.toHaveBeenCalled();
      expect(places.find).not.toHaveBeenCalled();
    });

    it("locates a place for a trip of the viewer's workspace only", async () => {
      const { places, service } = lookups();

      expect(await service.locatePlace(member, document.id, { googlePlaceId: googleId, sessionToken })).toEqual(located);
      await expect(service.locatePlace(member, "30000000-0000-4000-8000-000000000999", { googlePlaceId: googleId }))
        .rejects.toMatchObject({ kind: "not_found" });
      expect(places.locate).toHaveBeenCalledTimes(1);

      places.locate.mockResolvedValueOnce(null);
      await expect(service.locatePlace(member, document.id, { googlePlaceId: googleId })).rejects.toMatchObject({ kind: "not_found" });
    });

    it("finds the trip's own unplaced places by what the trip says about them", async () => {
      const { places, service } = lookups();
      const unknown = "30000000-0000-4000-8000-000000000998";

      expect(await service.findPlaces(member, document.id, [cafe(ids.cafeA), cafe(unknown)])).toEqual([
        { found: located, index: 0 },
        { found: null, index: 1 },
      ]);
      // No Google id or Maps link on the place: its name and locality are searched for, once.
      expect(places.find).toHaveBeenCalledTimes(1);
      expect(places.find).toHaveBeenCalledWith("Blue Door Cafe, Lake Town", document.countries.length === 1 ? document.countries[0] : undefined);
      expect(places.locate).toHaveBeenCalledWith(googleId);
    });

    it("finds records that have no place by their own words, and skips the ones that have one", async () => {
      // The hotel and the drive's start as the fixture has them (linked), and unlinked.
      const loose = documentToSnapshot(document);
      const unlinked = {
        ...loose,
        accommodations: loose.accommodations.map((stay) => ({ ...stay, place_id: null })),
        driving_plans: loose.driving_plans.map((plan) => ({ ...plan, origin_place_id: null, origin_text: "Airport" })),
        revision: 5,
        versions: {},
      };
      const places = {
        find: vi.fn(async () => googleId as string | null),
        locate: vi.fn(async () => located as typeof located | null),
        suggest: vi.fn(),
      };
      const service = createTripService({
        places,
        repository: fakeRepository({ getSnapshot: vi.fn(async () => unlinked) } as Partial<TripsRepository>).repository,
      });
      const country = document.countries.length === 1 ? document.countries[0] : undefined;

      expect(await service.findPlaces(member, document.id, [
        { accommodationId: ids.lodge, type: "stay" },
        { stopId: ids.stop2, type: "stop" },
        { drivingPlanId: ids.coastDrive, end: "origin", type: "routeEnd" },
        { itemId: ids.walk, type: "item" },
        { stopId: "30000000-0000-4000-8000-000000000997", type: "stop" },
      ])).toEqual([
        { found: located, index: 0 },
        { found: located, index: 1 },
        { found: located, index: 2 },
        { found: located, index: 3 },
        { found: null, index: 4 },
      ]);
      // The hotel by its name and address, a stop by its label, the start by its text.
      expect(places.find.mock.calls).toEqual([
        ["Lakeside Lodge, 1 Lakeside Road, Lake Town", country],
        ["Fruit stand", country],
        ["Airport", country],
      ]);
      // The entry carries a Google id, so it is located by that with no search.
      expect(places.locate).toHaveBeenCalledWith("ChIJ-example-glow-worm-cave");

      // When Google doesn't know the id the trip carries, the entry's words are searched for.
      places.find.mockClear();
      places.locate.mockResolvedValueOnce(null);
      expect(await service.findPlaces(member, document.id, [{ itemId: ids.walk, type: "item" }])).toEqual([{ found: located, index: 0 }]);
      expect(places.find.mock.calls).toEqual([["Glow-worm walk", country]]);

      // As the fixture has it, the hotel already has a place: nothing is looked up for it.
      const linked = createTripService({ places, repository: fakeRepository().repository });

      places.find.mockClear();
      expect(await linked.findPlaces(member, document.id, [{ accommodationId: ids.lodge, type: "stay" }])).toEqual([{ found: null, index: 0 }]);
      expect(places.find).not.toHaveBeenCalled();
    });

    it("names the trip's one country in a name search, so a bare name isn't matched near the server", async () => {
      const oneCountry = { ...documentToSnapshot({ ...document, countries: ["NZ"] }), revision: 5, versions: {} };
      const places = { find: vi.fn(async () => null as string | null), locate: vi.fn(), suggest: vi.fn() };
      const service = createTripService({
        places,
        repository: fakeRepository({ getSnapshot: vi.fn(async () => oneCountry) } as Partial<TripsRepository>).repository,
      });

      await service.findPlaces(member, document.id, [{ stopId: ids.stop2, type: "stop" }]);

      expect(places.find).toHaveBeenCalledWith("Fruit stand, New Zealand", "NZ");
    });

    it("keeps what was looked up when the cap is reached part-way, and reports the cap only when nothing was", async () => {
      const { places, service } = lookups();
      const capped = new PlacesLookupError("limit");

      // The first place is found; the cap refuses the second.
      places.find.mockResolvedValueOnce(googleId).mockRejectedValueOnce(capped);

      expect(await service.findPlaces(member, document.id, [cafe(ids.cafeA), cafe(ids.cafeB)])).toEqual([{ found: located, index: 0 }]);

      places.find.mockRejectedValue(capped);
      await expect(service.findPlaces(member, document.id, [cafe(ids.cafeA), cafe(ids.cafeB)])).rejects.toBe(capped);

      // Any other failure is still a failure.
      places.find.mockReset().mockRejectedValue(new PlacesLookupError("failed"));
      await expect(service.findPlaces(member, document.id, [cafe(ids.cafeA)])).rejects.toMatchObject({ reason: "failed" });
    });

    it("answers that lookups are not set up when the service has none", async () => {
      const service = createTripService({ repository: fakeRepository().repository });

      await expect(service.findPlaces(member, document.id, [cafe(ids.cafeA)])).rejects.toMatchObject({ reason: "not_configured" });
    });
  });

  describe("Google coordinates and their 30 days", () => {
    const googleId = "ChIJtestPlaceId0001";
    const day = 24 * 60 * 60 * 1000;
    const now = new Date("2030-06-01T00:00:00Z");

    it("records the fetch when coordinates are saved as Google's, and only then", async () => {
      const { repository } = fakeRepository();
      const service = createTripService({ repository });

      await service.applyChanges(member, document.id, {
        changes: [
          {
            entity: "place", fields: { coordinateSource: "google_places", googlePlaceId: googleId, lat: -44.7, lng: 169.1 }, id: ids.cafeA, op: "update",
          },
          {
            entity: "place", fields: { coordinateSource: "manual", lat: -44.8, lng: 169.2 }, id: ids.cafeB, op: "update",
          },
        ],
        expectedRevision: null,
      });

      expect(repository.markPlacesFetched).toHaveBeenCalledTimes(1);
      expect(repository.markPlacesFetched).toHaveBeenCalledWith(document.id, [ids.cafeA]);

      await service.applyChanges(member, document.id, {
        changes: [{ entity: "place", fields: { name: "Renamed" }, id: ids.cafeA, op: "update" }],
        expectedRevision: null,
      });
      expect(repository.markPlacesFetched).toHaveBeenCalledTimes(1);
    });

    it("fetches old coordinates again by id, and removes those of a place Google no longer knows", async () => {
      const { repository } = fakeRepository({
        stalePlaces: vi.fn(async () => [
          { googlePlaceId: googleId, id: ids.cafeA },
          { googlePlaceId: "ChIJgonePlaceId0002", id: ids.cafeB },
          // Deleted since it was listed.
          { googlePlaceId: googleId, id: "30000000-0000-4000-8000-000000000997" },
        ]),
      } as Partial<TripsRepository>);
      const places = {
        find: vi.fn(),
        locate: vi.fn(async (id: string) => (id === googleId ? { googlePlaceId: id, position: { lat: -44.70000049, lng: 169.1 } } : null)),
        suggest: vi.fn(),
      };
      const service = createTripService({ now: () => now, places, repository });

      expect(await service.refreshPlaces(member, document.id)).toEqual({ more: false, refreshed: 2, removed: 1 });
      // Three weeks old is old; one more than a batch is asked for, to know whether more are due.
      expect(repository.stalePlaces).toHaveBeenCalledWith(document.id, new Date(now.getTime() - 21 * day), 21);
      expect(repository.applyChanges).toHaveBeenCalledWith(document.id, 5, [
        {
          id: ids.cafeA, op: "update", row: { coordinate_source: "google_places", google_place_id: googleId, lat: -44.7, lng: 169.1 }, table: "trip_places",
        },
        {
          id: ids.cafeB, op: "update", row: { coordinate_source: null, lat: null, lng: null }, table: "trip_places",
        },
      ], userId);
      expect(repository.markPlacesFetched).toHaveBeenCalledWith(document.id, [ids.cafeA, "30000000-0000-4000-8000-000000000997"]);
    });

    it("does nothing when no coordinates are old, and says when more are due than one batch", async () => {
      const quiet = fakeRepository();
      const places = { find: vi.fn(), locate: vi.fn(async (id: string) => ({ googlePlaceId: id, position: { lat: 1, lng: 2 } })), suggest: vi.fn() };

      expect(await createTripService({ places, repository: quiet.repository }).refreshPlaces(member, document.id))
        .toEqual({ more: false, refreshed: 0, removed: 0 });
      expect(places.locate).not.toHaveBeenCalled();
      expect(quiet.repository.applyChanges).not.toHaveBeenCalled();

      const busy = fakeRepository({
        stalePlaces: vi.fn(async () => Array.from({ length: 21 }, () => ({ googlePlaceId: googleId, id: ids.cafeA }))),
      } as Partial<TripsRepository>);

      expect(await createTripService({ places, repository: busy.repository }).refreshPlaces(member, document.id))
        .toMatchObject({ more: true, refreshed: 20 });
      expect(places.locate).toHaveBeenCalledTimes(20);
    });

    it("refreshes for editors only, and changes nothing while lookups are down", async () => {
      const { repository } = fakeRepository({
        stalePlaces: vi.fn(async () => [{ googlePlaceId: googleId, id: ids.cafeA }]),
      } as Partial<TripsRepository>);

      for (const viewer of [full, highlights]) {
        await expect(createTripService({ repository }).refreshPlaces(viewer, document.id)).rejects.toThrow();
      }

      expect(repository.stalePlaces).not.toHaveBeenCalled();
      await expect(createTripService({ repository }).refreshPlaces(member, document.id)).rejects.toMatchObject({ reason: "not_configured" });
      expect(repository.applyChanges).not.toHaveBeenCalled();
    });

    it("keeps Google coordinates out of saved versions, which outlive the 30 days", async () => {
      const withGoogle = {
        ...document,
        places: document.places.map((place) => {
          if (place.id === ids.cafeA) {
            return {
              ...place, coordinateSource: "google_places" as const, coordinates: { lat: -44.7, lng: 169.1 }, googlePlaceId: googleId,
            };
          }

          return place.id === ids.cafeB ? { ...place, coordinateSource: "manual" as const, coordinates: { lat: -44.8, lng: 169.2 } } : place;
        }),
      };
      const { repository, saved } = fakeRepository({
        getSnapshot: vi.fn(async () => ({ ...documentToSnapshot(withGoogle), revision: 5, versions: {} })),
      } as Partial<TripsRepository>);

      await createTripService({ repository }).saveSnapshot(member, document.id, {});

      const kept = (saved[0].document as typeof withGoogle).places;

      expect(kept.find((place) => place.id === ids.cafeA)).toMatchObject({ googlePlaceId: googleId, name: "Blue Door Cafe" });
      expect(kept.find((place) => place.id === ids.cafeA)).not.toHaveProperty("coordinates");
      expect(kept.find((place) => place.id === ids.cafeA)).not.toHaveProperty("coordinateSource");
      expect(kept.find((place) => place.id === ids.cafeB)).toMatchObject({ coordinateSource: "manual", coordinates: { lat: -44.8, lng: 169.2 } });
    });
  });
});

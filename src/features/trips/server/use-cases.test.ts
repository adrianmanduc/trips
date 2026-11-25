import { describe, expect, it, vi } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import richTripV3 from "../fixtures/rich-trip.v3.json";
import { tripDocumentSchema } from "../schema/trip-document";

import { TripError } from "./errors";
import { documentToSnapshot } from "./persistence/document-snapshot";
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
    mutableColumns: vi.fn(async () => null),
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
});

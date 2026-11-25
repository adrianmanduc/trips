import { describe, expect, it, vi } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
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

/** An in-memory repository holding one trip at revision 5. */
function fakeRepository(overrides: Partial<TripsRepository> = {}) {
  const snapshot: StoredTripSnapshot = { ...documentToSnapshot(document), revision: 5, versions: {} };
  const created: { snapshot: TripSnapshot, kind: string }[] = [];

  const repository = {
    applyChanges: vi.fn(async () => 6),
    createFromSnapshot: vi.fn(async (value: TripSnapshot, _key: string, kind: string) => {
      created.push({ kind, snapshot: value });
      return value.trip.id;
    }),
    deleteTrip: vi.fn(async () => undefined),
    getHighlightsSnapshot: vi.fn(async () => documentToSnapshot(document)),
    getSnapshot: vi.fn(async (tripId: string) => (tripId === document.id ? snapshot : null)),
    listTrips: vi.fn(async () => []),
    mutableColumns: vi.fn(async () => null),
    setTodoStatus: vi.fn(async () => ({ completedAt: null, id: ids.visaTodo, status: "open" as const, version: 2 })),
    ...overrides,
  } as unknown as TripsRepository;

  return { created, repository };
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

  it("applies a confirmed date change at the previewed revision", async () => {
    const { repository } = fakeRepository();
    const service = createTripService({ newId: sequentialIds(), repository });

    const preview = await service.previewDateRange(member, document.id, { endDate: "2030-03-04", startDate: "2030-03-02" }, title);
    await service.confirmDateRange(member, document.id, { endDate: "2030-03-04", startDate: "2030-03-02" }, preview.revision, title);

    expect(preview).toMatchObject({ revision: 5, unscheduledDays: [{ sectionId: ids.day1 }] });
    expect(repository.applyChanges).toHaveBeenCalledWith(document.id, 5, expect.any(Array), userId);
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

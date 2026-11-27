import { createClient } from "@supabase/supabase-js";
import {
  afterAll, beforeAll, describe, expect, it, vi
} from "vitest";

import {
  driveChanges, driveValuesOf, hotelChanges, hotelValuesOf, newStop
} from "../domain/edit/guide-changes";
import { itemChanges, itemValuesOf, reorderChanges } from "../domain/edit/item-changes";
import {
  bookingChanges, bookingValuesOf, noteChanges, noteValuesOf, todoChanges, todoValuesOf
} from "../domain/edit/planning-changes";
import { newPrivateDetail, privateDetailChanges } from "../domain/edit/private-details";
import { deleteChange } from "../domain/edit/record-changes";
import { remapTripIds } from "../domain/remap-ids";
import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";

import { changeSetColumns } from "./persistence/change-columns";
import { createTripsRepository } from "./repository";
import { createTripService } from "./use-cases";

import type { TripDocument } from "../schema/trip-document";
import type { Viewer } from "@/features/access/viewer";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));
// Errors carry only codes, so printing them helps when the database rejects a call.
vi.mock("@/lib/logger", () => ({
  Logger: {
    error: (message: string, payload: unknown) => console.error(message, JSON.stringify(payload)),
    warn: vi.fn(),
  },
}));

/*
 * Runs against the local Supabase stack (`pnpm test:int`). Every workspace,
 * trip and user created here is deleted afterwards.
 */
const url = process.env.TRIPS_INT_SUPABASE_URL;
const key = process.env.TRIPS_INT_SUPABASE_SECRET_KEY;

if (!url || !key) {
  throw new Error("Run integration tests with `pnpm test:int` (local Supabase stack).");
}

// These tests create and delete data with the service role: never against a hosted project.
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
  throw new Error("Integration tests only run against a local Supabase stack.");
}

const client = createClient<Database>(url, key, { auth: { persistSession: false } });
const createdTrips = new Set<string>();
const createdWorkspaces = new Set<string>();
const dayTitle = (date: string) => `Day ${date}`;
let repository: ReturnType<typeof createTripsRepository>;
let service: ReturnType<typeof createTripService>;
let member: Viewer;
let memberUserId: string;
let workspaceId: string;

const operationKey = () => globalThis.crypto.randomUUID();

async function importRichTrip(): Promise<string> {
  const { tripId } = await service.confirmImport(member, JSON.stringify(richTripDocument), operationKey());
  createdTrips.add(tripId);
  return tripId;
}

async function exportOf(tripId: string): Promise<TripDocument> {
  return (await service.exportTrip(member, tripId)).document;
}

/**
 * Replaces every id by its position in the document and writes completion
 * instants one way (Postgres returns "+00:00" for "Z"), so copies compare.
 */
function normalizeIds(document: TripDocument): TripDocument {
  let counter = 0;
  const remapped = remapTripIds(document, () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`).document;

  return {
    ...remapped,
    todos: remapped.todos.map((todo) => ({
      ...todo,
      completedAt: todo.completedAt && new Date(todo.completedAt).toISOString(),
    })),
  };
}

async function idOf(tripId: string, pick: (trip: TripDocument) => string): Promise<string> {
  return pick(await exportOf(tripId));
}

beforeAll(async () => {
  const { data, error } = await client.auth.admin.createUser({
    email: `int-${globalThis.crypto.randomUUID()}@example.test`,
    email_confirm: true,
  });

  if (error || !data.user) {
    throw error ?? new Error("Could not create the test user");
  }

  memberUserId = data.user.id;
  workspaceId = await createWorkspace("Integration");
  member = { kind: "member", role: "owner", userId: memberUserId, workspaceId };
  repository = createTripsRepository(client, workspaceId);
  service = createTripService({ repository });
});

async function createWorkspace(name: string): Promise<string> {
  const { data, error } = await client.rpc("create_workspace", { p_name: name, p_owner: memberUserId });

  if (error || !data) {
    throw error ?? new Error("Could not create the test workspace");
  }

  createdWorkspaces.add(data);
  return data;
}

afterAll(async () => {
  for (const tripId of createdTrips) {
    await client.from("trips").delete().eq("id", tripId);
  }

  for (const id of createdWorkspaces) {
    await client.from("workspaces").delete().eq("id", id);
  }

  if (memberUserId) {
    await client.auth.admin.deleteUser(memberUserId);
  }
});

describe("trip service against the database", () => {
  it("allows exactly the columns the database allows", async () => {
    for (const [table, columns] of Object.entries(changeSetColumns())) {
      const allowed = await repository.mutableColumns(table);

      expect([...(allowed ?? [])].sort(), table).toEqual([...columns].sort());
    }
  });

  it("returns the same trip when an import confirmation is retried", async () => {
    const retryKey = operationKey();
    const first = await service.confirmImport(member, JSON.stringify(richTripDocument), retryKey);
    const second = await service.confirmImport(member, JSON.stringify(richTripDocument), retryKey);
    createdTrips.add(first.tripId);

    expect(second.tripId).toBe(first.tripId);
  });

  it("round-trips export → import → export without losing anything", async () => {
    const original = await importRichTrip();
    const exported = await exportOf(original);
    const { tripId: reimported } = await service.confirmImport(member, JSON.stringify(exported), operationKey());
    createdTrips.add(reimported);

    expect(normalizeIds(await exportOf(reimported))).toEqual(normalizeIds(exported));
    expect(normalizeIds(exported)).toEqual(normalizeIds(remapTripIds(
      (await import("../schema/trip-document")).tripDocumentSchema.parse(richTripDocument),
    ).document));
  });

  it("keeps two trips independent", async () => {
    const tripA = await importRichTrip();
    const tripB = await importRichTrip();
    const before = await exportOf(tripB);
    const placeA = await idOf(tripA, (trip) => trip.places[0].id);

    await service.applyChanges(member, tripA, {
      changes: [{ entity: "place", fields: { name: "Renamed cafe" }, id: placeA, op: "update" }],
      expectedRevision: null,
    });

    expect((await exportOf(tripA)).places[0].name).toBe("Renamed cafe");
    expect(await exportOf(tripB)).toEqual(before);
  });

  it("duplicates into an independent copy that shares its own stay", async () => {
    const original = await importRichTrip();
    const before = JSON.stringify(await exportOf(original));
    const { tripId: copy } = await service.duplicateTrip(member, original, { operationKey: operationKey(), title: "Copy" });
    createdTrips.add(copy);

    const copied = await exportOf(copy);
    const stayId = copied.accommodations[0].id;

    expect(copied.status).toBe("draft");
    expect(copied.sections.filter((section) => section.accommodationId === stayId)).toHaveLength(3);
    expect(stayId).not.toBe((await exportOf(original)).accommodations[0].id);

    const copyTodo = copied.todos.find((todo) => todo.status === "open");

    await service.applyChanges(member, copy, {
      changes: [
        { entity: "accommodation", fields: { name: "Different lodge" }, id: stayId, op: "update" },
        { entity: "place", id: copied.places[2].id, op: "delete" },
      ],
      expectedRevision: null,
    });

    if (copyTodo) {
      await service.setTodoStatus(member, copy, copyTodo.id, "done");
    }

    expect(JSON.stringify(await exportOf(original))).toBe(before);
    expect((await exportOf(copy)).sections.filter((section) => section.accommodationId === stayId)).toHaveLength(3);
  });

  it("rejects an edit built on an old revision", async () => {
    const tripId = await importRichTrip();
    const placeId = await idOf(tripId, (trip) => trip.places[0].id);
    const edit = { changes: [{ entity: "place" as const, fields: { name: "First" }, id: placeId, op: "update" as const }], expectedRevision: 1 };

    await service.applyChanges(member, tripId, edit);

    await expect(service.applyChanges(member, tripId, edit)).rejects.toMatchObject({ details: { code: "stale" }, kind: "conflict" });
  });

  it("rejects ticking a to-do through another trip", async () => {
    const tripA = await importRichTrip();
    const tripB = await importRichTrip();
    const todoOfB = await idOf(tripB, (trip) => trip.todos[0].id);

    await expect(service.setTodoStatus(member, tripA, todoOfB, "done")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("rejects a change that points at another trip's record, in the service and in the database", async () => {
    const tripA = await importRichTrip();
    const tripB = await importRichTrip();
    const dayOfA = await idOf(tripA, (trip) => trip.sections[1].id);
    const stayOfB = await idOf(tripB, (trip) => trip.accommodations[0].id);

    await expect(service.applyChanges(member, tripA, {
      changes: [{ entity: "section", fields: { accommodationId: stayOfB }, id: dayOfA, op: "update" }],
      expectedRevision: null,
    })).rejects.toMatchObject({ details: { code: "invalid_trip" }, kind: "invalid" });

    // Past the service's own check, the same-trip foreign key still refuses it.
    await expect(repository.applyChanges(tripA, null, [
      { id: dayOfA, op: "update", row: { accommodation_id: stayOfB }, table: "trip_sections" },
    ], null)).rejects.toMatchObject({ details: { code: "invalid_reference" }, kind: "invalid" });
  });

  it("keeps workspaces apart: another workspace's trips do not exist", async () => {
    const tripId = await importRichTrip();
    const otherWorkspace = await createWorkspace("Other");
    const otherService = createTripService({ repository: createTripsRepository(client, otherWorkspace) });
    const outsider: Viewer = { kind: "member", role: "owner", userId: memberUserId, workspaceId: otherWorkspace };

    await expect(otherService.getTrip(outsider, tripId)).rejects.toMatchObject({ kind: "not_found" });
    await expect(otherService.applyChanges(outsider, tripId, {
      changes: [{ entity: "trip", fields: { title: "Taken over" }, op: "update" }],
      expectedRevision: null,
    })).rejects.toMatchObject({ kind: "not_found" });
    expect((await otherService.listTrips(outsider)).map((trip) => trip.id)).not.toContain(tripId);
  });

  it("lets a date change through after someone ticked a to-do meanwhile", async () => {
    const tripId = await importRichTrip();
    const nextWindow = { endDate: "2030-03-04", startDate: "2030-03-02" };
    const preview = await service.previewDateRange(member, tripId, nextWindow, dayTitle);
    const todoId = await idOf(tripId, (trip) => trip.todos[0].id);

    await service.setTodoStatus(member, tripId, todoId, "done");
    await service.confirmDateRange(member, tripId, nextWindow, preview.revision, dayTitle);

    const trip = await exportOf(tripId);

    expect(trip.travelWindow).toEqual(nextWindow);
    expect(trip.sections.filter((section) => !section.date).map((section) => section.title)).toEqual(["Ideas", "Arrival and drive"]);
    expect(trip.todos.find((todo) => todo.id === todoId)?.status).toBe("done");
  });

  it("shows a Highlights viewer no private value straight from the database", async () => {
    const tripId = await importRichTrip();
    const viewer: Viewer = {
      accessLevel: "highlights", kind: "link", linkId: "link", tripId, workspaceId
    };
    const model = await service.getTrip(viewer, tripId);

    expect(model).toMatchObject({ audience: "viewer", content: "shareable" });
    expect(JSON.stringify(model)).not.toContain("SENTINEL");
    expect(model.trip.sections).toHaveLength(4);
    // ...and every shareable note and to-do, with the category that holds it.
    expect(model.trip.todos.map((todo) => todo.title)).toEqual(["Apply for the visa"]);
    expect(model.trip.todoCategories).toHaveLength(1);
    expect(model.trip.planningNotes).toHaveLength(1);
    expect(model.trip.sections[1].notes).toHaveLength(2);
    // The rental without its status, notes or reservation link.
    expect(model.trip).toMatchObject({ carRentals: [{ company: "Lakes Car Hire", vehicle: "Compact SUV or similar" }], rentsCar: true });
    expect(model.trip.carRentals[0]).not.toHaveProperty("status");
  });

  it("adds, edits and removes a car rental through a change set", async () => {
    const tripId = await importRichTrip();
    const rentalId = globalThis.crypto.randomUUID();

    await service.applyChanges(member, tripId, {
      changes: [
        { entity: "trip", fields: { rentsCar: false }, op: "update" },
        {
          entity: "carRental",
          fields: {
            company: "Hill Cars", dropOffDate: "2030-03-03", dropOffTime: "09:00", pickUpDate: "2030-03-02", sortOrder: 1,
          },
          id: rentalId,
          op: "create",
        },
      ],
      expectedRevision: null,
    });
    await service.applyChanges(member, tripId, {
      changes: [{ entity: "carRental", fields: { vehicle: "Small hatchback" }, id: rentalId, op: "update" }],
      expectedRevision: null,
    });

    const edited = await exportOf(tripId);

    expect(edited.rentsCar).toBe(false);
    expect(edited.carRentals[1]).toMatchObject({
      company: "Hill Cars", dropOff: { date: "2030-03-03", time: "09:00" }, id: rentalId, vehicle: "Small hatchback",
    });

    // Dropped off before it is picked up: the service refuses it.
    await expect(service.applyChanges(member, tripId, {
      changes: [{ entity: "carRental", fields: { dropOffDate: "2030-03-01" }, id: rentalId, op: "update" }],
      expectedRevision: null,
    })).rejects.toMatchObject({ details: { code: "invalid_trip" }, kind: "invalid" });

    await service.applyChanges(member, tripId, {
      changes: [{ entity: "carRental", id: rentalId, op: "delete" }],
      expectedRevision: null,
    });

    expect((await exportOf(tripId)).carRentals).toHaveLength(1);
  });

  it("moves, adds and reorders timeline entries as the editor does, even after a gap", async () => {
    const tripId = await importRichTrip();
    const before = await exportOf(tripId);
    const [day1, day2] = before.sections.filter((section) => section.date);
    const lunch = day1.items.find((item) => item.type === "meal");
    const lunchNote = day1.notes.find((note) => note.itemId === lunch?.id);

    if (!lunch || !lunchNote) {
      throw new Error("The rich fixture's first day has a meal with a note");
    }

    // Move lunch to the end of day 2: day 2 is renumbered, the note goes along, day 1 keeps a gap.
    await service.applyChanges(member, tripId, {
      changes: itemChanges({
        id: lunch.id,
        item: lunch,
        originalSectionId: day1.id,
        targetItemIds: day2.items.map((item) => item.id),
        values: { ...itemValuesOf(lunch, day1.id), sectionId: day2.id },
      }),
      expectedRevision: null,
    });

    const moved = await exportOf(tripId);
    const [movedDay1, movedDay2] = moved.sections.filter((section) => section.date);

    expect(movedDay2.items.at(-1)?.id).toBe(lunch.id);
    expect(movedDay2.notes.some((note) => note.id === lunchNote.id)).toBe(true);

    // Add to day 1, whose stored order now has a gap: the day is renumbered with it.
    const newId = globalThis.crypto.randomUUID();

    await service.applyChanges(member, tripId, {
      changes: itemChanges({
        id: newId,
        item: null,
        originalSectionId: movedDay1.id,
        targetItemIds: movedDay1.items.map((item) => item.id),
        values: { ...itemValuesOf(null, movedDay1.id), title: "Sunset walk" },
      }),
      expectedRevision: null,
    });

    const added = (await exportOf(tripId)).sections.find((section) => section.id === movedDay1.id);

    expect(added?.items.map((item) => item.id)).toEqual([...movedDay1.items.map((item) => item.id), newId]);

    // Reorder: the new entry first.
    const reordered = [newId, ...movedDay1.items.map((item) => item.id)];

    await service.applyChanges(member, tripId, { changes: reorderChanges(reordered), expectedRevision: null });

    expect((await exportOf(tripId)).sections.find((section) => section.id === movedDay1.id)?.items.map((item) => item.id)).toEqual(reordered);
  });

  it("edits a drive's stops and a hotel's nights as the guide editors do", async () => {
    const tripId = await importRichTrip();
    const before = await exportOf(tripId);
    const plan = before.drivingPlans.find((candidate) => candidate.stops.length >= 2);

    if (!plan) {
      throw new Error("The rich fixture has a drive with two stops");
    }

    // Drop the first stop (a gap), add one, then put the new one first: every stop is renumbered.
    const added = { ...newStop(), label: "Fruit stall" };
    const remaining = driveValuesOf(plan).stops.slice(1);
    const values = { ...driveValuesOf(plan), stops: [added, ...remaining] };

    await service.applyChanges(member, tripId, {
      changes: driveChanges({
        id: plan.id, plan, sortOrder: 0, values, versionOf: () => undefined,
      }),
      expectedRevision: null,
    });

    const edited = (await exportOf(tripId)).drivingPlans.find((candidate) => candidate.id === plan.id);

    expect(edited?.stops.map((stop) => stop.label)).toEqual(["Fruit stall", ...remaining.map((stop) => stop.label)]);

    // A new hotel for two dated nights, then deleted: the days lose only the link.
    const [night1, night2] = before.sections.filter((section) => section.date);
    const hotelId = globalThis.crypto.randomUUID();

    await service.applyChanges(member, tripId, {
      changes: hotelChanges({
        hotel: null,
        id: hotelId,
        nights: [{ id: night1.id }, { id: night2.id }],
        sortOrder: before.accommodations.length,
        values: { ...hotelValuesOf(null, { checkIn: night1.date, checkOut: night2.date }), name: "Harbour Inn" },
      }),
      expectedRevision: null,
    });

    expect((await exportOf(tripId)).sections.filter((section) => section.accommodationId === hotelId)).toHaveLength(2);

    await service.applyChanges(member, tripId, { changes: [deleteChange("accommodation", hotelId, undefined)], expectedRevision: null });

    const after = await exportOf(tripId);

    expect(after.accommodations.some((hotel) => hotel.id === hotelId)).toBe(false);
    expect(after.sections.find((section) => section.id === night1.id)?.title).toBe(night1.title);
    expect(after.sections.some((section) => section.accommodationId === hotelId)).toBe(false);
  });

  it("edits bookings, to-dos, notes, categories and private details as the editors do", async () => {
    const tripId = await importRichTrip();
    const before = await exportOf(tripId);
    const day = before.sections.find((section) => section.bookings.length > 0);
    const todo = before.todos.find((candidate) => candidate.sectionId);

    if (!day || !todo) {
      throw new Error("The rich fixture has a day with a booking and a day to-do");
    }

    // Delete the day's booking (a gap), then add two: the day is renumbered each time.
    await service.applyChanges(member, tripId, { changes: [deleteChange("bookingItem", day.bookings[0].id, undefined)], expectedRevision: null });
    const [first, second] = [globalThis.crypto.randomUUID(), globalThis.crypto.randomUUID()];

    for (const [id, name, existing] of [[first, "Cruise", []], [second, "Caves", [first]]] as const) {
      await service.applyChanges(member, tripId, {
        changes: bookingChanges({
          booking: null, dayBookingIds: [...existing], id, sectionId: day.id, values: { ...bookingValuesOf(null), name },
        }),
        expectedRevision: null,
      });
    }

    // A to-do edited "from Trip To-dos": made trip-wide in another category. The day no longer lists it.
    const category = before.todoCategories.find((candidate) => candidate.id !== todo.categoryId) ?? before.todoCategories[0];

    await service.applyChanges(member, tripId, {
      changes: todoChanges({
        id: todo.id, sortOrder: 0, todo, values: { ...todoValuesOf(todo), categoryId: category.id, sectionId: "" },
      }),
      expectedRevision: null,
    });

    // A trip-wide planning note, and a private reference on the new booking.
    const noteId = globalThis.crypto.randomUUID();
    const reference = { ...newPrivateDetail("booking_reference"), reference: "XYZ789" };

    await service.applyChanges(member, tripId, {
      changes: [
        ...noteChanges({
          id: noteId, note: null, sectionId: null, sortOrder: before.planningNotes.length, values: { ...noteValuesOf(null), text: "No red-eyes" },
        }),
        ...privateDetailChanges({
          after: [reference], before: [], target: { id: second, type: "bookingItem" }, versionOf: () => undefined,
        }),
      ],
      expectedRevision: null,
    });

    const after = await exportOf(tripId);
    const editedDay = after.sections.find((section) => section.id === day.id);

    expect(editedDay?.bookings.map((booking) => booking.name)).toEqual(["Cruise", "Caves"]);
    expect(after.todos.find((candidate) => candidate.id === todo.id)).toMatchObject({ categoryId: category.id });
    expect(after.todos.find((candidate) => candidate.id === todo.id)?.sectionId).toBeUndefined();
    expect(after.planningNotes.at(-1)).toMatchObject({ id: noteId, text: "No red-eyes", visibility: "private" });
    expect(after.sensitive.find((detail) => detail.id === reference.id)).toMatchObject({
      category: "booking_reference", fields: { reference: "XYZ789" }, target: { id: second, type: "bookingItem" },
    });

    // Deleting the booking takes its private details with it.
    await service.applyChanges(member, tripId, { changes: [deleteChange("bookingItem", second, undefined)], expectedRevision: null });

    expect((await exportOf(tripId)).sensitive.some((detail) => detail.id === reference.id)).toBe(false);
  });

  it("imports a file into an existing trip, replacing its content but keeping the trip", async () => {
    const tripId = await importRichTrip();
    const otherId = await importRichTrip();
    const revisionOf = async (id: string) => {
      const model = await service.getTrip(member, id);

      return model.audience === "member" ? model.revision : 0;
    };

    // Another trip's export, retitled, goes into this one: everything is replaced, ids are fresh.
    const file = { ...(await exportOf(otherId)), title: "Replaced from a file" };
    const before = await exportOf(tripId);
    const revision = await revisionOf(tripId);

    await expect(service.importIntoTrip(member, tripId, JSON.stringify(file), revision + 1)).rejects.toMatchObject({ kind: "conflict" });

    const result = await service.importIntoTrip(member, tripId, JSON.stringify(file), revision);
    const after = await exportOf(tripId);

    expect(result.revision).toBe(revision + 1);
    expect(after.id).toBe(tripId);
    expect(after.title).toBe("Replaced from a file");
    expect(after.sections.map((section) => section.title)).toEqual(file.sections.map((section) => section.title));
    expect(after.sections.some((section) => before.sections.some((old) => old.id === section.id))).toBe(false);
    // The other trip is untouched, and the content matches the file apart from ids.
    // Both trips started from the same fixture, so the other one still has its original title.
    expect((await exportOf(otherId)).title).toBe(before.title);
    expect(normalizeIds({ ...after, id: file.id, slug: file.slug })).toEqual(normalizeIds(file));
    // What was there is saved first, and only once (the refused attempt saved nothing).
    expect((await service.listSnapshots(member, tripId)).map((snapshot) => snapshot.kind)).toEqual(["before_import"]);
  });

  it("restores a snapshot with the same ids and today's ticks, and undoes that from the snapshot saved first", async () => {
    const tripId = await importRichTrip();
    const revisionOf = async () => {
      const model = await service.getTrip(member, tripId);

      return model.audience === "member" ? model.revision : 0;
    };
    // Ticks stay as they are now, so compare everything else.
    const withoutTicks = (trip: TripDocument) => ({
      ...trip,
      todos: trip.todos.map(({ completedAt: _completedAt, status: _status, ...todo }) => todo),
    });

    const { id: snapshotId } = await service.saveSnapshot(member, tripId, { name: "Before edits" });
    const saved = await exportOf(tripId);
    const [day] = saved.sections;
    const openTodo = saved.todos.find((todo) => todo.status !== "done");

    if (!openTodo) {
      throw new Error("The fixture needs an open to-do");
    }

    await service.applyChanges(member, tripId, {
      changes: [{ entity: "section", fields: { title: "Edited after the snapshot" }, id: day.id, op: "update" }],
      expectedRevision: null,
    });
    await service.setTodoStatus(member, tripId, openTodo.id, "done");
    const edited = await exportOf(tripId);

    await expect(service.restoreSnapshot(member, tripId, snapshotId, (await revisionOf()) - 1)).rejects.toMatchObject({ kind: "conflict" });
    await service.restoreSnapshot(member, tripId, snapshotId, await revisionOf());
    const restored = await exportOf(tripId);

    expect(withoutTicks(restored)).toEqual(withoutTicks(saved));
    expect(restored.sections[0]).toMatchObject({ id: day.id, title: day.title });
    expect(restored.todos.find((todo) => todo.id === openTodo.id)?.status).toBe("done");

    const snapshots = await service.listSnapshots(member, tripId);
    expect(snapshots.map(({ byYou, kind, name }) => ({ byYou, kind, name }))).toEqual([
      { byYou: true, kind: "before_restore", name: null },
      { byYou: true, kind: "manual", name: "Before edits" },
    ]);

    await service.restoreSnapshot(member, tripId, snapshots[0].id, await revisionOf());

    expect(withoutTicks(await exportOf(tripId))).toEqual(withoutTicks(edited));
  });

  it("refuses a change set the database would refuse, before writing", async () => {
    const tripId = await importRichTrip();
    const [first, second] = (await exportOf(tripId)).sections;

    await expect(service.applyChanges(member, tripId, {
      changes: [{ entity: "section", fields: { sortOrder: 0 }, id: second.id, op: "update" }],
      expectedRevision: null,
    })).rejects.toMatchObject({ details: { code: "duplicate", field: "trip_sections_order" }, kind: "invalid" });
    expect((await exportOf(tripId)).sections[0].id).toBe(first.id);
  });

  it("tells a reused operation key apart from a stale trip", async () => {
    const reusedKey = operationKey();
    const { tripId } = await service.confirmImport(member, JSON.stringify(richTripDocument), reusedKey);
    createdTrips.add(tripId);

    await expect(service.duplicateTrip(member, tripId, { operationKey: reusedKey, title: "Copy" }))
      .rejects.toMatchObject({ details: { code: "operation_key_reused" }, kind: "conflict" });
  });

  it("deletes a trip only at the confirmed revision", async () => {
    const tripId = await importRichTrip();
    const { revision } = await service.applyChanges(member, tripId, {
      changes: [{ entity: "trip", fields: { title: "To delete" }, op: "update" }],
      expectedRevision: null,
    });

    await expect(service.deleteTrip(member, tripId, revision - 1)).rejects.toMatchObject({ kind: "conflict" });
    await service.deleteTrip(member, tripId, revision);
    await expect(service.getTrip(member, tripId)).rejects.toMatchObject({ kind: "not_found" });
  });

  it("lists a trip in progress with today's day, in the trip's time zone", async () => {
    const tripId = await importRichTrip();
    // 06:00 UTC on 2 March is 19:00 the same day in Auckland, the fixture's zone.
    const onDayTwo = createTripService({ now: () => new Date("2030-03-02T06:00:00Z"), repository });
    const listed = (await onDayTwo.listTrips(member)).find((trip) => trip.id === tripId);

    expect(listed).toMatchObject({ phase: "now", today: { dayNumber: 2, title: "Lake day" } });

    const afterwards = createTripService({ now: () => new Date("2030-04-01T12:00:00Z"), repository });

    expect((await afterwards.listTrips(member)).find((trip) => trip.id === tripId))
      .toMatchObject({ phase: "past", today: null });
  });

  it("keeps fixture ids out of imported trips", async () => {
    const tripId = await importRichTrip();

    expect(JSON.stringify(await exportOf(tripId))).not.toContain(ids.lodge);
  });

  it("gives a duplicate's Google places the original's fetch dates, so its pins outlive the night", async () => {
    const tripId = await importRichTrip();
    const cafe = (await service.getTrip(member, tripId)).trip.places.find((place) => place.name === "Blue Door Cafe");
    const fetchedAt = async (trip: string, placeId: string) => (await client.from("trip_place_fetches")
      .select("fetched_at").eq("trip_id", trip)
      .eq("place_id", placeId)
      .maybeSingle()).data?.fetched_at;

    if (!cafe) {
      throw new Error("The fixture has no Blue Door Cafe");
    }

    await service.applyChanges(member, tripId, {
      changes: [{
        entity: "place", fields: { coordinateSource: "google_places", googlePlaceId: "ChIJtestPlaceId0002", lat: -44.7, lng: 169.1 }, id: cafe.id, op: "update",
      }],
      expectedRevision: null,
    });
    await client.from("trip_place_fetches").update({ fetched_at: "2026-01-02T03:04:05+00:00" }).eq("trip_id", tripId)
      .eq("place_id", cafe.id);

    const { tripId: copy } = await service.duplicateTrip(member, tripId, { operationKey: operationKey(), title: "Copy with pins" });
    createdTrips.add(copy);
    const copiedCafe = (await service.getTrip(member, copy)).trip.places.find((place) => place.name === "Blue Door Cafe");

    expect(copiedCafe).toMatchObject({ coordinateSource: "google_places", coordinates: { lat: -44.7, lng: 169.1 } });
    expect(new Date(await fetchedAt(copy, copiedCafe?.id ?? "") ?? 0).toISOString()).toBe("2026-01-02T03:04:05.000Z");

    // As old as the original's, not of unknown age: what the nightly job removes is only what this lists.
    expect(await repository.stalePlaces(copy, new Date("2026-01-01T00:00:00Z"), 10)).toEqual([]);
  });

  it("keeps Google coordinates inside their 30 days: recorded on save, refreshed when old, out of saved versions", async () => {
    const tripId = await importRichTrip();
    const cafe = (await service.getTrip(member, tripId)).trip.places.find((place) => place.name === "Blue Door Cafe");
    const googlePlaceId = "ChIJtestPlaceId0001";
    const locate = vi.fn(async (id: string): Promise<{ googlePlaceId: string, position: { lat: number, lng: number } } | null> => (
      { googlePlaceId: id, position: { lat: -44.75, lng: 169.25 } }
    ));
    const places = { find: vi.fn(), locate, suggest: vi.fn() };
    const placeOf = async () => (await service.getTrip(member, tripId)).trip.places.find((place) => place.id === cafe?.id);

    if (!cafe) {
      throw new Error("The fixture has no Blue Door Cafe");
    }

    await service.applyChanges(member, tripId, {
      changes: [{
        entity: "place", fields: { coordinateSource: "google_places", googlePlaceId, lat: -44.7, lng: 169.1 }, id: cafe.id, op: "update",
      }],
      expectedRevision: null,
    });

    // Just fetched: nothing to refresh, and nothing asked of Google.
    expect(await createTripService({ places, repository }).refreshPlaces(member, tripId)).toEqual({ more: false, refreshed: 0, removed: 0 });
    expect(locate).not.toHaveBeenCalled();

    // A saved version holds the Google id, not Google's coordinates.
    await service.saveSnapshot(member, tripId, { name: "With a Google place" });

    const [snapshot] = await repository.listSnapshots(tripId);
    const saved = await repository.getSnapshotDocument(tripId, snapshot.id) as TripDocument;

    expect(saved.places.find((place) => place.id === cafe.id)).toMatchObject({ googlePlaceId });
    expect(saved.places.find((place) => place.id === cafe.id)).not.toHaveProperty("coordinates");

    // Three weeks on, a planner opens the map: fetched again by id.
    const later = createTripService({ now: () => new Date(Date.now() + 22 * 24 * 60 * 60 * 1000), places, repository });

    expect(await later.refreshPlaces(member, tripId)).toEqual({ more: false, refreshed: 1, removed: 0 });
    expect(locate).toHaveBeenCalledWith(googlePlaceId);
    expect(await placeOf()).toMatchObject({ coordinateSource: "google_places", coordinates: { lat: -44.75, lng: 169.25 } });

    // Moved by hand, the coordinates are the planner's own and are never refreshed.
    await service.applyChanges(member, tripId, {
      changes: [{
        entity: "place", fields: { coordinateSource: "manual", lat: -44.76, lng: 169.26 }, id: cafe.id, op: "update",
      }],
      expectedRevision: null,
    });
    expect(await later.refreshPlaces(member, tripId)).toEqual({ more: false, refreshed: 0, removed: 0 });

    // Google's again, then Google forgets the place: the coordinates go, the id stays.
    await service.applyChanges(member, tripId, {
      changes: [{
        entity: "place", fields: { coordinateSource: "google_places", lat: -44.7, lng: 169.1 }, id: cafe.id, op: "update",
      }],
      expectedRevision: null,
    });
    locate.mockResolvedValueOnce(null);
    expect(await later.refreshPlaces(member, tripId)).toEqual({ more: false, refreshed: 0, removed: 1 });

    const gone = await placeOf();

    expect(gone).toMatchObject({ googlePlaceId });
    expect(gone).not.toHaveProperty("coordinates");
  });
});

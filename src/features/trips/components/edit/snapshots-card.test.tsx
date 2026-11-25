import {
  cleanup, fireEvent, screen, waitFor, within
} from "@testing-library/react";
import {
  afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

import { toastManager } from "@/components/ui/toast";

import { summarizeTripDocument } from "../../domain/summary";
import { httpError, renderWithTrip, richTrip } from "../../fixtures/trip-test-utils";

import { SnapshotsCard } from "./snapshots-card";

import type { TripSnapshotListItem } from "../../types";

const mocks = vi.hoisted(() => ({
  deleteSnapshot: vi.fn(),
  listSnapshots: vi.fn(),
  previewRestore: vi.fn(),
  restoreSnapshot: vi.fn(),
  saveSnapshot: vi.fn(),
}));

vi.mock("../../api/service", async (importOriginal) => ({ ...await importOriginal<object>(), ...mocks }));

const tripId = richTrip.id;
const mine: TripSnapshotListItem = {
  byYou: true, createdAt: "2026-11-20T10:00:00Z", id: "s1", kind: "manual", name: "Before reshuffling",
};
const automatic: TripSnapshotListItem = {
  byYou: false, createdAt: "2026-11-19T10:00:00Z", id: "s2", kind: "before_import", name: null,
};
const summary = summarizeTripDocument(richTrip);

beforeEach(() => {
  mocks.listSnapshots.mockResolvedValue([mine, automatic]);
  mocks.previewRestore.mockResolvedValue({
    current: summary, revision: 7, snapshot: { ...summary, title: "Older plan" }, upgradedFrom: null,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SnapshotsCard", () => {
  it("lists saved versions, naming automatic ones by why they were saved", async () => {
    renderWithTrip(<SnapshotsCard tripId={tripId} />);

    expect(await screen.findByText("Before reshuffling")).not.toBeNull();
    expect(screen.getByText(/^Saved by you,/)).not.toBeNull();
    expect(screen.getByText("Before importing a file")).not.toBeNull();
    expect(screen.getByText(/^Saved automatically,/)).not.toBeNull();
  });

  it("says when there are none yet", async () => {
    mocks.listSnapshots.mockResolvedValueOnce([]);
    renderWithTrip(<SnapshotsCard tripId={tripId} />);

    expect(await screen.findByText("No snapshots yet.")).not.toBeNull();
  });

  it("saves a snapshot with an optional name", async () => {
    mocks.saveSnapshot.mockResolvedValueOnce({ id: "s3" });
    renderWithTrip(<SnapshotsCard tripId={tripId} />);
    await screen.findByText("Before reshuffling");

    fireEvent.click(screen.getByRole("button", { name: "Save snapshot" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "  South Island  " } });
    fireEvent.click(dialog.getByRole("button", { name: "Save snapshot" }));

    await waitFor(() => expect(mocks.saveSnapshot).toHaveBeenCalledWith(tripId, { name: "South Island" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("says to delete one when the trip has 20 saved", async () => {
    const add = vi.spyOn(toastManager, "add");
    mocks.saveSnapshot.mockRejectedValueOnce(httpError(422, { code: "too_many_snapshots" }));
    renderWithTrip(<SnapshotsCard tripId={tripId} />);
    await screen.findByText("Before reshuffling");

    fireEvent.click(screen.getByRole("button", { name: "Save snapshot" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save snapshot" }));

    await waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({
      title: "This trip has 20 saved snapshots. Delete one to save another.", type: "error",
    })));
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  it("compares the snapshot with the trip now, then restores at the compared revision", async () => {
    mocks.restoreSnapshot.mockResolvedValueOnce({ revision: 9 });
    renderWithTrip(<SnapshotsCard tripId={tripId} />);
    await screen.findByText("Before reshuffling");

    fireEvent.click(screen.getByRole("button", { name: "Actions for Before reshuffling" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Restore" }));
    const dialog = within(await screen.findByRole("dialog"));

    expect(await dialog.findByText("Older plan")).not.toBeNull();
    expect(dialog.getByText(richTrip.title)).not.toBeNull();
    expect(mocks.restoreSnapshot).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Restore this version" }));

    await waitFor(() => expect(mocks.restoreSnapshot).toHaveBeenCalledWith(tripId, "s1", { expectedRevision: 7 }));
  });

  it("restores nothing when the trip changed meanwhile, and compares again", async () => {
    mocks.restoreSnapshot.mockRejectedValueOnce(httpError(409, { code: "stale" }));
    renderWithTrip(<SnapshotsCard tripId={tripId} />);
    await screen.findByText("Before reshuffling");

    fireEvent.click(screen.getByRole("button", { name: "Actions for Before reshuffling" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Restore" }));
    const dialog = within(await screen.findByRole("dialog"));
    await dialog.findByText("Older plan");
    fireEvent.click(dialog.getByRole("button", { name: "Restore this version" }));

    expect(await dialog.findByText(/Someone changed the trip since you opened this/)).not.toBeNull();
    await waitFor(() => expect(mocks.previewRestore.mock.calls.length).toBeGreaterThan(1));
  });

  it.each([
    [404, "This snapshot no longer exists."],
    [422, "This snapshot can't be restored"],
  ] as const)("offers only Cancel when the snapshot can't be compared (%s)", async (status, message) => {
    mocks.previewRestore.mockReset().mockRejectedValue(httpError(status, { code: "invalid_snapshot" }));
    renderWithTrip(<SnapshotsCard tripId={tripId} />);
    await screen.findByText("Before reshuffling");

    fireEvent.click(screen.getByRole("button", { name: "Actions for Before reshuffling" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Restore" }));
    const dialog = within(await screen.findByRole("dialog"));

    expect(await dialog.findByText(new RegExp(message))).not.toBeNull();
    expect(dialog.queryByRole("button", { name: "Restore this version" })).toBeNull();
    expect(dialog.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(dialog.getByRole("button", { name: "Cancel" })).not.toBeNull();
  });

  it("deletes a snapshot only after a confirmation", async () => {
    mocks.deleteSnapshot.mockResolvedValueOnce(undefined);
    renderWithTrip(<SnapshotsCard tripId={tripId} />);
    await screen.findByText("Before importing a file");

    fireEvent.click(screen.getByRole("button", { name: "Actions for Before importing a file" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(mocks.deleteSnapshot).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete snapshot" }));

    await waitFor(() => expect(mocks.deleteSnapshot).toHaveBeenCalledWith(tripId, "s2"));
  });
});

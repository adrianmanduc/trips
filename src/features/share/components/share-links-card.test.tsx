import {
  cleanup, fireEvent, screen, waitFor, within
} from "@testing-library/react";
import {
  afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

import { renderWithTrip, richTrip } from "@/features/trips/fixtures/trip-test-utils";

import { ShareLinksCard } from "./share-links-card";

import type { ShareLink } from "../types";

const mocks = vi.hoisted(() => ({
  createShareLink: vi.fn(),
  deleteShareLink: vi.fn(),
  listShareLinks: vi.fn(),
  setShareLinkPassword: vi.fn(),
  updateShareLink: vi.fn(),
}));

vi.mock("../api/service", () => mocks);

const tripId = richTrip.id;
const parents: ShareLink = {
  accessLevel: "highlights", createdAt: "2026-11-01T10:00:00Z", enabled: true, id: "l1", lastUsedAt: null, name: "Parents",
};

beforeEach(() => {
  mocks.listShareLinks.mockResolvedValue([parents]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ShareLinksCard", () => {
  it("lists each link with its level and whether it has been opened", async () => {
    renderWithTrip(<ShareLinksCard tripId={tripId} />);

    expect(await screen.findByText("Parents")).not.toBeNull();
    expect(screen.getByText("Highlights")).not.toBeNull();
    expect(screen.getByText("Not opened yet")).not.toBeNull();
    const preview = screen.getByRole("link", { name: "Preview as Full trip" });
    expect(preview.getAttribute("href")).toBe(`/trips/${tripId}/preview/full/travel/today`);
    expect(preview.getAttribute("target")).toBe("_blank");
  });

  it("creates a Highlights link with a suggested password and shows that password once", async () => {
    mocks.createShareLink.mockResolvedValueOnce({ id: "new-link" });
    renderWithTrip(<ShareLinksCard tripId={tripId} />);
    await screen.findByText("Parents");

    fireEvent.click(screen.getByRole("button", { name: "New link" }));
    const dialog = within(await screen.findByRole("dialog"));
    // A name is required; nothing is sent without it.
    fireEvent.click(dialog.getByRole("button", { name: "Create link" }));
    expect(await dialog.findByText("Give the link a name.")).not.toBeNull();
    expect(mocks.createShareLink).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "Hiking group" } });
    const password = (dialog.getByLabelText("Password") as HTMLInputElement).value;
    expect(password).toMatch(/^(?:[a-z]+-){4}\d{2}$/);
    fireEvent.click(dialog.getByRole("button", { name: "Create link" }));

    await waitFor(() => expect(mocks.createShareLink).toHaveBeenCalledWith(tripId, { accessLevel: "highlights", name: "Hiking group", password }));
    const ready = within(await screen.findByRole("dialog", { name: "Link ready" }));
    expect((ready.getByLabelText("Password") as HTMLInputElement).value).toBe(password);
    expect((ready.getByLabelText("Link") as HTMLInputElement).value).toMatch(/\/share\/new-link$/);
  });

  it("asks before changing a link's level, then sends only the new level", async () => {
    mocks.updateShareLink.mockResolvedValueOnce(undefined);
    renderWithTrip(<ShareLinksCard tripId={tripId} />);
    await screen.findByText("Parents");

    fireEvent.click(screen.getByRole("button", { name: "Actions for Parents" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Change to Full trip" }));
    expect(mocks.updateShareLink).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Change to Full trip" }));

    await waitFor(() => expect(mocks.updateShareLink).toHaveBeenCalledWith(tripId, "l1", { accessLevel: "full" }));
  });

  it("switches a link off at once", async () => {
    mocks.updateShareLink.mockResolvedValueOnce(undefined);
    renderWithTrip(<ShareLinksCard tripId={tripId} />);
    await screen.findByText("Parents");

    fireEvent.click(screen.getByRole("switch", { name: "Parents works" }));

    await waitFor(() => expect(mocks.updateShareLink).toHaveBeenCalledWith(tripId, "l1", { enabled: false }));
  });

  it("deletes a link only after a confirmation", async () => {
    mocks.deleteShareLink.mockResolvedValueOnce(undefined);
    renderWithTrip(<ShareLinksCard tripId={tripId} />);
    await screen.findByText("Parents");

    fireEvent.click(screen.getByRole("button", { name: "Actions for Parents" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete link" }));
    expect(mocks.deleteShareLink).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete link" }));

    await waitFor(() => expect(mocks.deleteShareLink).toHaveBeenCalledWith(tripId, "l1"));
  });
});

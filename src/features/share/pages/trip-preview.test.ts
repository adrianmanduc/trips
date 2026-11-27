import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { TripPreviewLayout, redirectPreviewToToday, requireFullPreview } from "./trip-preview";

import type { Viewer } from "@/features/access/viewer";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  usePathname: () => "/",
}));

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  getToday: vi.fn(),
  getTrip: vi.fn(),
  viewer: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/features/auth/server/context", () => ({ getRequestMemberAccess: mocks.access }));
vi.mock("@/features/trips/server/context", () => ({
  createTripsContext: async () => ({ service: { getToday: mocks.getToday, getTrip: mocks.getTrip }, viewer: mocks.viewer() as Viewer }),
}));
vi.mock("@/features/trips/server/map-settings", () => ({ getMapSettings: () => null }));

const tripId = "a0000000-0000-4000-8000-000000000000";
const member = (role: "owner" | "viewer"): Viewer => ({
  kind: "member", role, userId: "u-1", workspaceId: "ws-1",
} as Viewer);
const signedIn = { email: "planner@example.test", status: "member", userId: "u-1" };
const layout = (accessLevel: string, id = tripId) => TripPreviewLayout({ accessLevel, children: null, tripId: id });

afterEach(() => vi.clearAllMocks());

describe("the preview layout", () => {
  it("reads the trip as a share-link viewer at the previewed level, never as the planner", async () => {
    mocks.access.mockResolvedValueOnce(signedIn);
    mocks.viewer.mockReturnValue(member("owner"));
    mocks.getTrip.mockResolvedValueOnce({ trip: { id: tripId } });

    await layout("highlights");

    expect(mocks.getTrip).toHaveBeenCalledWith({
      accessLevel: "highlights", kind: "link", linkId: "preview", tripId, workspaceId: "ws-1",
    }, tripId);
  });

  it("sends a signed-out visitor to sign in, and back to the preview afterwards", async () => {
    mocks.access.mockResolvedValueOnce({ status: "signed-out" });

    await expect(layout("full")).rejects.toThrow(`REDIRECT /sign-in?redirectTo=${encodeURIComponent(`/trips/${tripId}/preview/full/travel/today`)}`);
    expect(mocks.getTrip).not.toHaveBeenCalled();
  });

  it("doesn't exist for a level that isn't one, or for a member who can't manage share links", async () => {
    await expect(layout("everything")).rejects.toThrow("NOT_FOUND");

    mocks.access.mockResolvedValueOnce(signedIn);
    mocks.viewer.mockReturnValue(member("viewer"));

    await expect(layout("full")).rejects.toThrow("NOT_FOUND");
    expect(mocks.getTrip).not.toHaveBeenCalled();
  });
});

describe("pages of the complete trip only", () => {
  it("exist in a Full trip preview and not in a Highlights one", () => {
    expect(() => requireFullPreview("full")).not.toThrow();
    expect(() => requireFullPreview("highlights")).toThrow("NOT_FOUND");
  });
});

describe("where a preview opens", () => {
  it("is today's day inside the preview during the trip, else its Summary", async () => {
    mocks.viewer.mockReturnValue(member("owner"));
    mocks.getToday.mockResolvedValueOnce({ section: { id: "day-3" } });

    await expect(redirectPreviewToToday(tripId, "full")).rejects.toThrow(`REDIRECT /trips/${tripId}/preview/full/travel/days/day-3`);

    mocks.getToday.mockResolvedValueOnce({ section: null });

    await expect(redirectPreviewToToday(tripId, "highlights")).rejects.toThrow(`REDIRECT /trips/${tripId}/preview/highlights/travel`);
  });
});

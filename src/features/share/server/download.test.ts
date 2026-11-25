import {
  afterEach, describe, expect, it, vi
} from "vitest";

const mocks = vi.hoisted(() => ({ resolveLinkViewer: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/trips/server/context", () => ({ createTripServiceFor: vi.fn() }));
vi.mock("./link-access", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  resolveLinkViewer: mocks.resolveLinkViewer,
}));

import { TripError } from "@/features/trips/server/errors";

import { downloadSharedTrip } from "./download";

import type { LinkViewer } from "./link-access";

const linkId = "6c9a69d1-a634-470a-8f38-9ee06e670bbd";
const viewer: LinkViewer = {
  accessLevel: "highlights", kind: "link", linkId, tripId: "7a000000-0000-4000-8000-000000000000", workspaceId: "0a000000-0000-4000-8000-000000000000",
};
const request = (id = linkId) => new Request(`https://trips.test/share/${id}/download`);

afterEach(() => {
  vi.clearAllMocks();
});

describe("downloadSharedTrip", () => {
  it("sends the viewer's own copy as a file that is never cached or indexed", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(viewer);
    const exportTrip = vi.fn(async () => ({ document: { format: "trip-share", trip: { title: "Lakes" } }, filename: "lakes.shared-trip.json" }));

    const response = await downloadSharedTrip(request(), linkId, exportTrip);

    expect(exportTrip).toHaveBeenCalledWith(viewer);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"lakes.shared-trip.json\"");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(JSON.parse(await response.text())).toEqual({ format: "trip-share", trip: { title: "Lakes" } });
  });

  it("sends a browser without the link's session to the gate, and never exports", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(null);
    const exportTrip = vi.fn();

    const response = await downloadSharedTrip(request(), linkId, exportTrip);

    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(`/share/${linkId}`);
    expect(exportTrip).not.toHaveBeenCalled();
  });

  it("only answers at the link's canonical spelling", async () => {
    const upper = linkId.toUpperCase();
    const exportTrip = vi.fn();

    const response = await downloadSharedTrip(request(upper), upper, exportTrip);

    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(`/share/${linkId}`);
    expect(mocks.resolveLinkViewer).not.toHaveBeenCalled();
  });

  it("answers not found when the trip is gone", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(viewer);

    const response = await downloadSharedTrip(request(), linkId, vi.fn(async () => {
      throw TripError.notFound();
    }));

    expect(response.status).toBe(404);
  });
});

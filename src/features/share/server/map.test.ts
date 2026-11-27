import {
  afterEach, describe, expect, it, vi
} from "vitest";

const mocks = vi.hoisted(() => ({ enforceRateLimit: vi.fn(), resolveLinkViewer: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/trips/server/context", () => ({ createTripServiceFor: vi.fn() }));
vi.mock("@/lib/api/rate-limit", () => ({ enforceRateLimit: mocks.enforceRateLimit, getClientIp: () => "203.0.113.7" }));
vi.mock("./link-access", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  resolveLinkViewer: mocks.resolveLinkViewer,
}));

import { MapAccessError, TripError } from "@/features/trips/server/errors";
import { ApiError } from "@/lib/api/errors";

import { openSharedMap } from "./map";

import type { LinkViewer } from "./link-access";

const linkId = "6c9a69d1-a634-470a-8f38-9ee06e670bbd";
const viewer: LinkViewer = {
  accessLevel: "highlights", kind: "link", linkId, tripId: "7a000000-0000-4000-8000-000000000000", workspaceId: "0a000000-0000-4000-8000-000000000000",
};
const access = { google: { apiKey: "browser-key", mapId: "map" }, provider: "google" as const };
const request = (headers: Record<string, string> = { "sec-fetch-site": "same-origin" }, id = linkId) =>
  new Request(`https://trips.test/share/${id}/map`, { headers, method: "POST" });

afterEach(() => {
  vi.clearAllMocks();
});

describe("openSharedMap", () => {
  it("hands an unlocked link's viewer what the map needs, never cached or indexed", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(viewer);
    const openMap = vi.fn(async () => access);

    const response = await openSharedMap(request(), linkId, openMap);

    expect(openMap).toHaveBeenCalledWith(viewer);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await response.json()).toEqual({ data: access });
  });

  it("gives no key without the link's session (the gate, a crawler, a locked link)", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(null);
    const openMap = vi.fn();

    const response = await openSharedMap(request(), linkId, openMap);

    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
    expect(openMap).not.toHaveBeenCalled();
  });

  it("only answers this site's own pages, and only at the link's canonical spelling", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(viewer);
    const openMap = vi.fn(async () => access);
    const upper = linkId.toUpperCase();

    expect((await openSharedMap(request({ "sec-fetch-site": "cross-site" }), linkId, openMap)).status).toBe(403);
    expect((await openSharedMap(request(undefined, upper), upper, openMap)).status).toBe(401);
    expect(openMap).not.toHaveBeenCalled();
  });

  it("answers 429 without a key once the cap on map loads is reached", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(viewer);

    const response = await openSharedMap(request(), linkId, async () => {
      throw new MapAccessError("limit");
    });

    expect(response.status).toBe(429);
    expect(JSON.stringify(await response.json())).not.toContain("browser-key");
  });

  it("answers 503 when maps are off and 404 when the trip is gone", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(viewer);

    expect((await openSharedMap(request(), linkId, async () => {
      throw new MapAccessError("not_configured");
    })).status).toBe(503);
    expect((await openSharedMap(request(), linkId, async () => {
      throw TripError.notFound();
    })).status).toBe(404);
  });

  it("lets one address ask only so often per link, and hands out nothing past that", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(viewer);
    mocks.enforceRateLimit.mockRejectedValueOnce(ApiError.tooManyRequests(60));

    const openMap = vi.fn(async () => access);
    const response = await openSharedMap(request(), linkId, openMap);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(await response.text()).toBe("");
    expect(openMap).not.toHaveBeenCalled();
    expect(mocks.enforceRateLimit).toHaveBeenCalledWith("write", `${linkId}:203.0.113.7`, "share-map");
  });

  it("does not spend the rate limit on callers without the link's session", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(null);

    expect((await openSharedMap(request(), linkId, vi.fn())).status).toBe(401);
    expect(mocks.enforceRateLimit).not.toHaveBeenCalled();
  });
});

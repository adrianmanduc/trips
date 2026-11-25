import {
  afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

import { allowUnlock } from "./link-access";
import { readShareSession } from "./link-session";
import { lockShareLink, unlockShareLink } from "./unlock";

import type * as LinkAccess from "./link-access";
import type { ShareLinkState } from "./link-session";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

const mocks = vi.hoisted(() => ({
  hit: vi.fn(async () => true),
  lookup: vi.fn(),
  touch: vi.fn(async () => undefined),
  verify: vi.fn(),
}));

vi.mock("./link-access", async (importOriginal) => ({
  ...await importOriginal<typeof LinkAccess>(),
  createShareAccessRepository: () => ({ hit: mocks.hit, lookup: mocks.lookup, touch: mocks.touch }),
}));
vi.mock("./password", () => ({
  hashSharePassword: async () => "$argon2id$decoy",
  verifySharePassword: mocks.verify,
}));

const secret = "test-secret-that-is-long-enough-for-hmac-signing";
const linkId = "6c9a69d1-a634-470a-8f38-9ee06e670bbd";
const link: ShareLinkState = {
  accessLevel: "highlights",
  enabled: true,
  expiresAt: null,
  linkId,
  passwordHash: "$argon2id$real",
  revision: 2,
  tripId: "a0000000-0000-4000-8000-000000000000",
  workspaceId: "ws-1",
};

const unlock = (password: string | null, id = linkId) => {
  const body = new FormData();

  if (password !== null) {
    body.set("password", password);
  }

  return unlockShareLink(new Request(`https://trips.test/share/${id}/unlock`, {
    body, headers: { "x-real-ip": "203.0.113.7" }, method: "POST",
  }), id);
};

beforeEach(() => {
  vi.stubEnv("SHARE_LINK_SECRET", secret);
  mocks.lookup.mockResolvedValue(link);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("unlocking a share link", () => {
  it("opens the trip with a signed, path-scoped, 7-day session on the right password", async () => {
    mocks.verify.mockResolvedValueOnce(true);
    const response = await unlock("kiwi-harbour-sunset-fern-42");

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}/travel/today`);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("cache-control")).toBe("private, no-store");

    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`Path=/share/${linkId}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toContain("Max-Age=604800");

    const token = response.cookies.get("trips_share")?.value;
    expect(readShareSession(token, linkId, secret)).toMatchObject({ level: "highlights", rev: 2, tripId: link.tripId });
    expect(mocks.verify).toHaveBeenCalledWith("$argon2id$real", "kiwi-harbour-sunset-fern-42");
    expect(mocks.touch).toHaveBeenCalledWith(linkId);
  });

  it("goes back to the gate on a wrong password, setting nothing", async () => {
    mocks.verify.mockResolvedValueOnce(false);
    const response = await unlock("wrong");

    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}?error=password`);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(mocks.touch).not.toHaveBeenCalled();
  });

  it("answers an unknown or switched-off link exactly like a wrong password, after the same hashing work", async () => {
    mocks.verify.mockResolvedValue(true);

    for (const state of [null, { ...link, enabled: false }]) {
      mocks.lookup.mockResolvedValueOnce(state);
      const response = await unlock("kiwi-harbour-sunset-fern-42");

      expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}?error=password`);
      expect(response.headers.get("set-cookie")).toBeNull();
    }

    expect(mocks.verify).toHaveBeenCalledWith("$argon2id$decoy", "kiwi-harbour-sunset-fern-42");
  });

  it("refuses once any throttle bucket is full, before checking the password", async () => {
    mocks.hit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const response = await unlock("kiwi-harbour-sunset-fern-42");

    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}?error=throttled`);
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("refuses a missing or oversized password without counting or hashing", async () => {
    expect((await unlock(null)).headers.get("location")).toContain("?error=password");
    expect((await unlock("x".repeat(201))).headers.get("location")).toContain("?error=password");
    expect(mocks.hit).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("sends a malformed link id to the gate", async () => {
    expect((await unlock("anything", "not-a-link")).headers.get("location")).toBe("https://trips.test/share/not-a-link");
  });
});

describe("throttling", () => {
  it("counts the attempt per link and hashed source, per link and site-wide, never the raw address", async () => {
    const hit = vi.fn(async (_bucket: string, _windowSeconds: number, _limit: number) => true);

    await expect(allowUnlock({ hit }, linkId, "hashed-source")).resolves.toBe(true);
    expect(hit.mock.calls.map(([bucket]) => bucket)).toEqual([`unlock:${linkId}:hashed-source`, `unlock:${linkId}`, "unlock:all"]);
  });
});

describe("locking", () => {
  it("clears this link's session and shows the gate", () => {
    const response = lockShareLink(new Request(`https://trips.test/share/${linkId}/lock`, { method: "POST" }), linkId);

    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}`);
    expect(response.headers.get("set-cookie")).toMatch(new RegExp(`trips_share=;.*Path=/share/${linkId}`));
  });
});

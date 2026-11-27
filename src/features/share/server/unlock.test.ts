import {
  afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

import { readShareSession } from "./link-session";
import { lockShareLink, unlockShareLink } from "./unlock";

import type { ShareAccessRepository } from "./access-repository";
import type { ShareLinkState } from "./link-session";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

const mocks = vi.hoisted(() => ({ verify: vi.fn() }));

vi.mock("./password", () => ({ verifySharePassword: mocks.verify }));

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

type Repository = { [K in "hit" | "lookup" | "touch"]: ReturnType<typeof vi.fn<ShareAccessRepository[K]>> };

let repository: Repository;
const buckets = () => repository.hit.mock.calls.map(([bucket]) => bucket);

const post = (path: string, body?: FormData, site = "same-origin") => new Request(`https://trips.test${path}`, {
  body, headers: { "sec-fetch-site": site, "x-real-ip": "203.0.113.7" }, method: "POST",
});

const unlock = (password: string | null, id = linkId, site = "same-origin") => {
  const body = new FormData();

  if (password !== null) {
    body.set("password", password);
  }

  return unlockShareLink(post(`/share/${id}/unlock`, body, site), id, repository);
};

beforeEach(() => {
  vi.stubEnv("SHARE_LINK_SECRET", secret);
  repository = {
    hit: vi.fn<ShareAccessRepository["hit"]>(async () => true),
    lookup: vi.fn<ShareAccessRepository["lookup"]>(async () => link),
    touch: vi.fn<ShareAccessRepository["touch"]>(async () => undefined),
  };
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

    expect(readShareSession(response.cookies.get("trips_share")?.value, linkId, secret)).toMatchObject({ level: "highlights", rev: 2, tripId: link.tripId });
    expect(mocks.verify).toHaveBeenCalledWith("$argon2id$real", "kiwi-harbour-sunset-fern-42");
    expect(repository.touch).toHaveBeenCalledWith(linkId);
  });

  it("opens straight on the landing page it is given, and on the today address if that can't be worked out", async () => {
    const open = (landingOf: () => Promise<string>) => {
      const body = new FormData();

      body.set("password", "kiwi-harbour-sunset-fern-42");
      mocks.verify.mockResolvedValueOnce(true);

      return unlockShareLink(post(`/share/${linkId}/unlock`, body, "same-origin"), linkId, repository, landingOf);
    };

    expect((await open(async () => `/share/${linkId}/travel/days/day-3`)).headers.get("location"))
      .toBe(`https://trips.test/share/${linkId}/travel/days/day-3`);
    expect((await open(async () => Promise.reject(new Error("database")))).headers.get("location"))
      .toBe(`https://trips.test/share/${linkId}/travel/today`);
  });

  it("counts the source first, then the link per source, per link and site-wide", async () => {
    mocks.verify.mockResolvedValueOnce(true);
    await unlock("kiwi-harbour-sunset-fern-42");

    const source = buckets()[0].slice("unlock-source:".length);

    expect(source).toMatch(/^[\w-]{32}$/);
    expect(buckets()).toEqual([`unlock-source:${source}`, `unlock:${linkId}:${source}`, `unlock:${linkId}`, "unlock:all"]);
    // The address itself is never a key.
    expect(buckets().join(" ")).not.toContain("203.0.113.7");
  });

  it("treats an upper-case spelling as the same link: same counts, canonical cookie and address", async () => {
    mocks.verify.mockResolvedValueOnce(true);
    const response = await unlock("kiwi-harbour-sunset-fern-42", linkId.toUpperCase());

    expect(repository.lookup).toHaveBeenCalledWith(linkId);
    expect(buckets().slice(1, 3)).toEqual([expect.stringMatching(new RegExp(`^unlock:${linkId}:`)), `unlock:${linkId}`]);
    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}/travel/today`);
    expect(response.headers.get("set-cookie")).toContain(`Path=/share/${linkId}`);
  });

  it("goes back to the gate on a wrong password, setting nothing", async () => {
    mocks.verify.mockResolvedValueOnce(false);
    const response = await unlock("wrong-password");

    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}?error=password`);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(repository.touch).not.toHaveBeenCalled();
  });

  it("answers a link that isn't open like a wrong password, without hashing or counting it against any link", async () => {
    for (const state of [null, { ...link, enabled: false }, { ...link, expiresAt: "2000-01-01T00:00:00Z" }]) {
      repository.lookup.mockResolvedValueOnce(state);
      repository.hit.mockClear();
      const response = await unlock("kiwi-harbour-sunset-fern-42");

      expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}?error=password`);
      expect(buckets()).toEqual([expect.stringMatching(/^unlock-source:/)]);
    }

    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("refuses a source over its site-wide allowance before looking anything up", async () => {
    repository.hit.mockResolvedValueOnce(false);
    const response = await unlock("kiwi-harbour-sunset-fern-42");

    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}?error=throttled`);
    expect(repository.lookup).not.toHaveBeenCalled();
    expect(buckets()).toHaveLength(1);
  });

  it("stops at the first full link bucket, before checking the password", async () => {
    repository.hit.mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const response = await unlock("kiwi-harbour-sunset-fern-42");

    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}?error=throttled`);
    expect(buckets()).toHaveLength(3);
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("refuses a missing or oversized password without counting or hashing", async () => {
    expect((await unlock(null)).headers.get("location")).toContain("?error=password");
    expect((await unlock("x".repeat(201))).headers.get("location")).toContain("?error=password");
    expect(repository.hit).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("sends a malformed link id to the gate", async () => {
    expect((await unlock("anything", "not-a-link")).headers.get("location")).toBe("https://trips.test/share/not-a-link");
    expect(repository.hit).not.toHaveBeenCalled();
  });

  it("refuses a post from another site", async () => {
    const response = await unlock("kiwi-harbour-sunset-fern-42", linkId, "cross-site");

    expect(response.status).toBe(403);
    expect(repository.hit).not.toHaveBeenCalled();
  });
});

describe("locking", () => {
  it("clears this link's session and shows the gate", () => {
    const response = lockShareLink(post(`/share/${linkId}/lock`), linkId);

    expect(response.headers.get("location")).toBe(`https://trips.test/share/${linkId}`);
    expect(response.headers.get("set-cookie")).toMatch(new RegExp(`trips_share=;.*Path=/share/${linkId}`));
  });

  it("refuses another site, and never puts a malformed id into a cookie path", () => {
    expect(lockShareLink(post(`/share/${linkId}/lock`, undefined, "cross-site"), linkId).status).toBe(403);

    const response = lockShareLink(post("/share/x/lock"), "x;Domain=evil.test");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("location")).toBe("https://trips.test/share/x%3BDomain%3Devil.test");
  });
});

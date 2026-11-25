import {
  describe, expect, it, vi
} from "vitest";

import {
  claimsFor, hashSource, isLinkOpen, readShareSession, sessionMatchesLink, signShareSession
} from "./link-session";

import type { ShareLinkState } from "./link-session";

vi.mock("server-only", () => ({}));

const secret = "test-secret-that-is-long-enough-for-hmac-signing";
const now = Date.parse("2026-11-25T10:00:00Z");
const link: ShareLinkState = {
  accessLevel: "highlights",
  enabled: true,
  expiresAt: null,
  linkId: "link-1",
  passwordHash: "$argon2id$hash",
  revision: 3,
  tripId: "trip-1",
  workspaceId: "ws-1",
};

const token = signShareSession(claimsFor(link, now), secret);

describe("share sessions", () => {
  it("reads back a session it signed, for its own link, until it expires after 7 days", () => {
    expect(readShareSession(token, "link-1", secret, now)).toMatchObject({ level: "highlights", linkId: "link-1", rev: 3, tripId: "trip-1" });
    expect(readShareSession(token, "link-1", secret, now + 6 * 86_400_000)).not.toBeNull();
    expect(readShareSession(token, "link-1", secret, now + 7 * 86_400_000 + 1000)).toBeNull();
  });

  it("refuses a tampered token, another link's token and another secret", () => {
    const [payload, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...claimsFor(link, now), level: "full" })).toString("base64url");

    expect(readShareSession(`${forged}.${signature}`, "link-1", secret, now)).toBeNull();
    expect(readShareSession(`${payload}.${signature.slice(1)}x`, "link-1", secret, now)).toBeNull();
    expect(readShareSession(token, "link-2", secret, now)).toBeNull();
    expect(readShareSession(token, "link-1", `${secret}-rotated`, now)).toBeNull();
    expect(readShareSession(undefined, "link-1", secret, now)).toBeNull();
    expect(readShareSession("not-a-token", "link-1", secret, now)).toBeNull();
  });

  it("ends a session when the link moves on: new revision, new level, switched off, other trip, expired or gone", () => {
    const claims = claimsFor(link, now);

    expect(sessionMatchesLink(claims, link, now)).toBe(true);
    expect(sessionMatchesLink(claims, { ...link, revision: 4 }, now)).toBe(false);
    expect(sessionMatchesLink(claims, { ...link, accessLevel: "full" }, now)).toBe(false);
    expect(sessionMatchesLink(claims, { ...link, enabled: false }, now)).toBe(false);
    expect(sessionMatchesLink(claims, { ...link, tripId: "trip-2" }, now)).toBe(false);
    expect(sessionMatchesLink(claims, { ...link, expiresAt: "2026-11-25T09:00:00Z" }, now)).toBe(false);
    expect(sessionMatchesLink(claims, null, now)).toBe(false);
  });

  it("opens only links that are on, have a password and haven't expired", () => {
    expect(isLinkOpen(link, now)).toBe(true);
    expect(isLinkOpen({ ...link, passwordHash: null }, now)).toBe(false);
    expect(isLinkOpen({ ...link, expiresAt: "2026-12-01T00:00:00Z" }, now)).toBe(true);
  });

  it("hashes the unlock source so the address is never stored", () => {
    expect(hashSource("203.0.113.7", secret)).not.toContain("203");
    expect(hashSource("203.0.113.7", secret)).toBe(hashSource("203.0.113.7", secret));
    expect(hashSource("203.0.113.8", secret)).not.toBe(hashSource("203.0.113.7", secret));
  });
});

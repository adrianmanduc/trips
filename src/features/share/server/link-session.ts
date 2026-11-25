import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import type { ShareAccessLevel } from "@/features/access/permissions";

/** Days a share-link session lasts in one browser. */
export const SHARE_SESSION_DAYS = 7;
export const SHARE_SESSION_SECONDS = SHARE_SESSION_DAYS * 24 * 60 * 60;

/** One cookie name for every link: each cookie is scoped to its own `/share/<linkId>` path. */
export const SHARE_SESSION_COOKIE = "trips_share";

/** What a session carries. `rev` must still be the link's revision, so rotating, disabling or a level change ends it. */
export type ShareSessionClaims = {
  aud: "share-link",
  linkId: string,
  tripId: string,
  level: ShareAccessLevel,
  rev: number,
  /** Expiry, seconds since the epoch. */
  exp: number
};

/** The link as the database knows it now (from `share_link_lookup`). */
export type ShareLinkState = {
  linkId: string,
  tripId: string,
  workspaceId: string,
  accessLevel: ShareAccessLevel,
  enabled: boolean,
  revision: number,
  passwordHash: string | null,
  expiresAt: string | null
};

const MIN_SECRET_LENGTH = 32;

/** `SHARE_LINK_SECRET`, required: without it no session can be signed or trusted. */
export function shareLinkSecret(): string {
  const secret = process.env.SHARE_LINK_SECRET;

  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error("SHARE_LINK_SECRET is missing or shorter than 32 characters");
  }

  return secret;
}

/** A key per purpose, derived from the secret, so session signatures and source hashes never share a key. */
const keyFor = (secret: string, purpose: "session" | "source") => createHmac("sha256", secret).update(`trips:${purpose}`).digest();

const mac = (secret: string, payload: string) => createHmac("sha256", keyFor(secret, "session")).update(payload).digest("base64url");

/** `<payload>.<signature>`, both base64url. */
export function signShareSession(claims: ShareSessionClaims, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");

  return `${payload}.${mac(secret, payload)}`;
}

const isClaims = (value: unknown): value is ShareSessionClaims => {
  const claims = value as Partial<ShareSessionClaims> | null;

  return typeof claims === "object" && claims !== null
    && claims.aud === "share-link"
    && typeof claims.linkId === "string" && typeof claims.tripId === "string"
    && (claims.level === "full" || claims.level === "highlights")
    && Number.isInteger(claims.rev) && Number.isInteger(claims.exp);
};

/**
 * The claims of a token signed with `secret`, for this link and not expired;
 * null for anything else (tampered, other link, expired, malformed).
 */
export function readShareSession(token: string | undefined, linkId: string, secret: string, now = Date.now()): ShareSessionClaims | null {
  const [payload, signature, extra] = token?.split(".") ?? [];

  if (!payload || !signature || extra !== undefined) {
    return null;
  }

  const expected = Buffer.from(mac(secret, payload));
  const given = Buffer.from(signature);

  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return null;
  }

  try {
    const claims: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));

    return isClaims(claims) && claims.linkId === linkId && claims.exp * 1000 > now ? claims : null;
  } catch {
    return null;
  }
}

/** Whether a link can be opened at all: it exists, is on, has a password and hasn't expired. */
export function isLinkOpen(link: ShareLinkState | null, now = Date.now()): link is ShareLinkState & { passwordHash: string } {
  return link !== null && link.enabled && link.passwordHash !== null
    && (link.expiresAt === null || Date.parse(link.expiresAt) > now);
}

/** Whether a session still matches the link: same trip, revision and level, and the link still open. */
export function sessionMatchesLink(claims: ShareSessionClaims, link: ShareLinkState | null, now = Date.now()): boolean {
  return isLinkOpen(link, now)
    && link.linkId === claims.linkId
    && link.tripId === claims.tripId
    && link.revision === claims.rev
    && link.accessLevel === claims.level;
}

/** New claims for a link just unlocked. */
export function claimsFor(link: ShareLinkState, now = Date.now()): ShareSessionClaims {
  return {
    aud: "share-link",
    exp: Math.floor(now / 1000) + SHARE_SESSION_SECONDS,
    level: link.accessLevel,
    linkId: link.linkId,
    rev: link.revision,
    tripId: link.tripId,
  };
}

/** The unlock source (client address) as an opaque key: the address itself is never stored. */
export function hashSource(source: string, secret: string): string {
  return createHmac("sha256", keyFor(secret, "source")).update(source).digest("base64url")
    .slice(0, 32);
}

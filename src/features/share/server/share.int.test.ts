import { randomBytes } from "node:crypto";

import {
  afterAll, beforeAll, describe, expect, it, vi
} from "vitest";

import { richTripDocument } from "@/features/trips/fixtures/rich-trip";

/*
 * Share links end to end against the local Supabase stack (`pnpm test:int`):
 * real links, real argon2 hashes, the real unlock and download handlers and
 * the real Highlights read path. Only the cookie jar and the admin client's
 * address are stand-ins. Everything created here is deleted afterwards.
 */
const stack = vi.hoisted(() => {
  const url = process.env.TRIPS_INT_SUPABASE_URL;
  const key = process.env.TRIPS_INT_SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error("Run integration tests with `pnpm test:int` (local Supabase stack).");
  }

  // These tests create and delete data with the service role: never against a hosted project.
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("Integration tests only run against a local Supabase stack.");
  }

  /** The browser's cookies for the request being handled. */
  return { jar: new Map<string, string>(), key, url };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ Logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("@/lib/supabase/admin", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(stack.url, stack.key, { auth: { persistSession: false } });

  return { createAdminClient: () => client };
});
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (stack.jar.has(name) ? { name, value: stack.jar.get(name) } : undefined) }),
}));

import { createTripsRepository } from "@/features/trips/server/repository";
import { createTripService } from "@/features/trips/server/use-cases";
import { createAdminClient } from "@/lib/supabase/admin";

import { downloadSharedTrip } from "./download";
import { resolveLinkViewer } from "./link-access";
import { SHARE_SESSION_COOKIE } from "./link-session";
import { hashSharePassword } from "./password";
import { createShareLinksRepository } from "./repository";
import { unlockShareLink } from "./unlock";
import { createShareLinkService } from "./use-cases";

import type { Viewer } from "@/features/access/viewer";

const client = createAdminClient();
const { jar } = stack;
let userId: string;
let workspaceId: string;
let member: Viewer;
let tripId: string;
let links: ReturnType<typeof createShareLinkService>;
// Test values only, generated for this run.
const passwords = { full: `full-${randomBytes(9).toString("base64url")}`, highlights: `hl-${randomBytes(9).toString("base64url")}` };
// One made-up client address per run, so the per-source throttle never carries over between runs.
const sourceIp = `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`;

function unlockRequest(linkId: string, password: string) {
  const body = new FormData();
  body.set("password", password);

  return new Request(`https://trips.test/share/${linkId}/unlock`, {
    body, headers: { "sec-fetch-site": "same-origin", "x-real-ip": sourceIp }, method: "POST",
  });
}

/** Unlocks like the gate's form; returns the session cookie it set, if any. */
async function unlock(linkId: string, password: string): Promise<string | null> {
  const response = await unlockShareLink(unlockRequest(linkId, password), linkId);

  return response.cookies.get(SHARE_SESSION_COOKIE)?.value || null;
}

/** Downloads as a browser holding `session` would. */
async function download(linkId: string, session: string | null) {
  jar.clear();

  if (session) {
    jar.set(SHARE_SESSION_COOKIE, session);
  }

  const response = await downloadSharedTrip(new Request(`https://trips.test/share/${linkId}/download`), linkId);

  return { body: await response.text(), response };
}

async function viewerFor(linkId: string, session: string | null) {
  jar.clear();

  if (session) {
    jar.set(SHARE_SESSION_COOKIE, session);
  }

  return resolveLinkViewer(linkId);
}

beforeAll(async () => {
  vi.stubEnv("SHARE_LINK_SECRET", randomBytes(32).toString("base64url"));

  const { data, error } = await client.auth.admin.createUser({ email: `share-int-${globalThis.crypto.randomUUID()}@example.test`, email_confirm: true });

  if (error || !data.user) {
    throw error ?? new Error("Could not create the test user");
  }

  userId = data.user.id;
  const workspace = await client.rpc("create_workspace", { p_name: "Share integration", p_owner: userId });

  if (workspace.error || !workspace.data) {
    throw workspace.error ?? new Error("Could not create the test workspace");
  }

  workspaceId = workspace.data;
  member = { kind: "member", role: "owner", userId, workspaceId };
  const trips = createTripService({ repository: createTripsRepository(client, workspaceId) });
  ({ tripId } = await trips.confirmImport(member, JSON.stringify(richTripDocument), globalThis.crypto.randomUUID()));
  links = createShareLinkService({ hashPassword: hashSharePassword, repository: createShareLinksRepository(client, workspaceId) });
});

afterAll(async () => {
  vi.unstubAllEnvs();

  if (tripId) {
    await client.from("trips").delete().eq("id", tripId);
  }

  if (workspaceId) {
    await client.from("workspaces").delete().eq("id", workspaceId);
  }

  if (userId) {
    await client.auth.admin.deleteUser(userId);
  }
});

describe("share links against the database", () => {
  it("never puts a private value in a Highlights download, and puts them all in a Full trip one", async () => {
    const highlights = await links.create(member, tripId, { accessLevel: "highlights", name: "SENTINEL-LINK-NAME", password: passwords.highlights });
    const full = await links.create(member, tripId, { accessLevel: "full", name: "Family", password: passwords.full });

    const shareable = await download(highlights.id, await unlock(highlights.id, passwords.highlights));
    const complete = await download(full.id, await unlock(full.id, passwords.full));

    expect(shareable.response.status).toBe(200);
    expect(JSON.parse(shareable.body)).toMatchObject({ format: "trip-share", trip: { id: tripId } });
    expect(shareable.body).not.toContain("SENTINEL");
    // No share-link data either: names, hashes, revisions.
    expect(shareable.body).not.toMatch(/\$argon2|passwordHash|"revision"/);
    expect(shareable.body).not.toMatch(/"(resources|privateDetails)"\s*:\s*\[\s*\{/);
    expect(complete.body).toContain("SENTINEL-PRICE");
    expect(complete.body).not.toContain("SENTINEL-LINK-NAME");
  });

  it("opens nothing without the right password, and a session opens only its own link", async () => {
    const one = await links.create(member, tripId, { accessLevel: "highlights", name: "One", password: passwords.highlights });
    const two = await links.create(member, tripId, { accessLevel: "full", name: "Two", password: passwords.full });

    expect(await unlock(one.id, "not-the-password")).toBeNull();

    const sessionForOne = await unlock(one.id, passwords.highlights);
    const leaked = await download(two.id, sessionForOne);

    expect(leaked.response.status).toBe(303);
    expect(leaked.body).not.toContain("SENTINEL");
    expect(await download(two.id, null)).toMatchObject({ response: { status: 303 } });
  });

  it("rotates and switches off two links on one trip independently", async () => {
    const parents = await links.create(member, tripId, { accessLevel: "highlights", name: "Parents", password: passwords.highlights });
    const friends = await links.create(member, tripId, { accessLevel: "full", name: "Friends", password: passwords.full });
    const parentsSession = await unlock(parents.id, passwords.highlights);
    const friendsSession = await unlock(friends.id, passwords.full);

    // A new password ends the parents' open session, and only theirs.
    await links.setPassword(member, tripId, parents.id, `${passwords.highlights}-new`);
    expect(await viewerFor(parents.id, parentsSession)).toBeNull();
    expect(await viewerFor(friends.id, friendsSession)).toMatchObject({ accessLevel: "full", tripId });

    // Switching the friends' link off ends theirs; the parents' new password still works.
    await links.update(member, tripId, friends.id, { enabled: false });
    expect(await viewerFor(friends.id, friendsSession)).toBeNull();
    expect(await unlock(friends.id, passwords.full)).toBeNull();
    expect(await viewerFor(parents.id, await unlock(parents.id, `${passwords.highlights}-new`))).toMatchObject({ accessLevel: "highlights" });
  });

  it("ends an open session when the link's level changes", async () => {
    const link = await links.create(member, tripId, { accessLevel: "full", name: "Level", password: passwords.full });
    const session = await unlock(link.id, passwords.full);

    await links.update(member, tripId, link.id, { accessLevel: "highlights" });

    expect(await viewerFor(link.id, session)).toBeNull();
    expect((await download(link.id, session)).body).not.toContain("SENTINEL");
  });
});

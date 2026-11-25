import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

import { Logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

import { SHARE_SESSION_COOKIE, readShareSession, sessionMatchesLink, shareLinkSecret } from "./link-session";

import type { ShareLinkState } from "./link-session";
import type { Viewer } from "@/features/access/viewer";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

export type LinkViewer = Extract<Viewer, { kind: "link" }>;

const linkIdSchema = z.uuid();

/** Whether `linkId` could be a link at all; anything else is simply unavailable. */
export const isLinkId = (linkId: string) => linkIdSchema.safeParse(linkId).success;

/**
 * The unauthenticated side of share links, on the service role: look a link
 * up by its id (no workspace: the id is the only thing a visitor has), record
 * an unlock, and count unlock attempts. Never exposed to browsers.
 */
export function createShareAccessRepository(client: SupabaseClient<Database>) {
  return {
    async lookup(linkId: string): Promise<ShareLinkState | null> {
      const { data, error } = await client.rpc("share_link_lookup", { p_link_id: linkId });

      if (error) {
        Logger.error("Share link lookup failed", { data: { code: error.code } });
        throw new Error("Share link lookup failed");
      }

      const row = data?.[0];

      return row
        ? {
          accessLevel: row.access_level,
          enabled: row.enabled,
          expiresAt: row.expires_at ?? null,
          linkId: row.link_id,
          passwordHash: row.password_hash ?? null,
          revision: row.revision,
          tripId: row.trip_id,
          workspaceId: row.workspace_id,
        }
        : null;
    },

    async touch(linkId: string): Promise<void> {
      const { error } = await client.rpc("share_link_touch", { p_link_id: linkId });

      // "Last opened" is a convenience for planners; a failed write never blocks the viewer.
      if (error) {
        Logger.warn("Share link touch failed", { data: { code: error.code } });
      }
    },

    /** Counts one attempt in `bucket`; false once the window's limit is passed. */
    async hit(bucket: string, windowSeconds: number, limit: number): Promise<boolean> {
      const { data, error } = await client.rpc("share_attempt_hit", { p_bucket: bucket, p_limit: limit, p_window_seconds: windowSeconds });

      if (error) {
        Logger.error("Share attempt count failed", { data: { code: error.code } });
        throw new Error("Share attempt count failed");
      }

      return data === true;
    },
  };
}

export type ShareAccessRepository = ReturnType<typeof createShareAccessRepository>;

/**
 * Unlock attempts allowed: per link and source (a typo or two, not a
 * guessing run), per link (a slow distributed run), and for the whole site
 * (a ceiling across links). Every attempt counts in every bucket.
 */
export const UNLOCK_LIMITS = [
  { bucket: (linkId: string, source: string) => `unlock:${linkId}:${source}`, limit: 10, windowSeconds: 15 * 60 },
  { bucket: (linkId: string) => `unlock:${linkId}`, limit: 60, windowSeconds: 60 * 60 },
  { bucket: () => "unlock:all", limit: 2000, windowSeconds: 60 * 60 },
] as const;

/** Whether this attempt is within every unlock limit. */
export async function allowUnlock(repository: Pick<ShareAccessRepository, "hit">, linkId: string, sourceHash: string): Promise<boolean> {
  const results = await Promise.all(UNLOCK_LIMITS.map(({ bucket, limit, windowSeconds }) =>
    repository.hit(bucket(linkId, sourceHash), windowSeconds, limit)));

  return results.every(Boolean);
}

/**
 * The share-link viewer for this request, or null: needs this link's signed
 * session cookie, and the link still on, unexpired and at the session's
 * revision and level. Anything else (no cookie, tampered, rotated, disabled,
 * deleted) is no viewer, and the caller shows the gate.
 */
export async function resolveLinkViewer(linkId: string): Promise<LinkViewer | null> {
  if (!isLinkId(linkId)) {
    return null;
  }

  const claims = readShareSession((await cookies()).get(SHARE_SESSION_COOKIE)?.value, linkId, shareLinkSecret());

  if (!claims) {
    return null;
  }

  const link = await createShareAccessRepository(createAdminClient()).lookup(linkId);

  return link && sessionMatchesLink(claims, link)
    ? {
      accessLevel: link.accessLevel, kind: "link", linkId, tripId: link.tripId, workspaceId: link.workspaceId,
    }
    : null;
}

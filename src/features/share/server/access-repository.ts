import "server-only";

import { Logger } from "@/lib/logger";

import type { ShareLinkState } from "./link-session";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

/** A failed share-access database call; only the Postgres code is logged, never values. */
function failed(what: string, code: string | undefined): Error {
  Logger.error(`${what} failed`, { data: { code } });

  return new Error(`${what} failed`);
}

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
        throw failed("Share link lookup", error.code);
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
        throw failed("Share attempt count", error.code);
      }

      return data === true;
    },
  };
}

export type ShareAccessRepository = ReturnType<typeof createShareAccessRepository>;

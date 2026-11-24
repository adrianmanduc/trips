import "server-only";

import { mapDatabaseError } from "@/features/trips/server/repository";

import type { ShareLink } from "../types";
import type { ShareAccessLevel } from "@/features/access/permissions";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ShareLinkChanges = {
  name?: string,
  accessLevel?: ShareAccessLevel,
  enabled?: boolean,
  passwordHash?: string
};

type NewShareLink = { id: string, name: string, accessLevel: ShareAccessLevel, passwordHash: string, actor: string | null };

type RpcResult = { error: { code?: string, message?: string, details?: string | null } | null };

const check = ({ error }: RpcResult) => {
  if (error) {
    throw mapDatabaseError(error);
  }
};

/**
 * Share links of one workspace's trips, through the workspace-scoped
 * database functions on the service role. Password hashes go in, never out.
 */
export function createShareLinksRepository(client: SupabaseClient<Database>, workspaceId: string) {
  const scope = { p_workspace_id: workspaceId };

  return {
    async list(tripId: string): Promise<ShareLink[]> {
      const { data, error } = await client.rpc("share_links_list", { ...scope, p_trip_id: tripId });
      check({ error });

      return (data ?? []).map((row) => ({
        accessLevel: row.access_level,
        createdAt: row.created_at,
        enabled: row.enabled,
        id: row.id,
        lastUsedAt: row.last_used_at ?? null,
        name: row.name,
      }));
    },

    async create(tripId: string, link: NewShareLink) {
      check(await client.rpc("share_link_create", {
        ...scope,
        p_access_level: link.accessLevel,
        // Generated types mark the argument required; the column allows null (no known author).
        p_actor: link.actor as string,
        p_link_id: link.id,
        p_name: link.name,
        p_password_hash: link.passwordHash,
        p_trip_id: tripId,
      }));
    },

    async update(tripId: string, linkId: string, changes: ShareLinkChanges) {
      check(await client.rpc("share_link_update", {
        ...scope,
        p_link_id: linkId,
        p_trip_id: tripId,
        ...(changes.name === undefined ? {} : { p_name: changes.name }),
        ...(changes.accessLevel === undefined ? {} : { p_access_level: changes.accessLevel }),
        ...(changes.enabled === undefined ? {} : { p_enabled: changes.enabled }),
        ...(changes.passwordHash === undefined ? {} : { p_password_hash: changes.passwordHash }),
      }));
    },

    async delete(tripId: string, linkId: string) {
      check(await client.rpc("share_link_delete", { ...scope, p_link_id: linkId, p_trip_id: tripId }));
    },
  };
}

export type ShareLinksRepository = ReturnType<typeof createShareLinksRepository>;

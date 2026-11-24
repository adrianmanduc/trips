import "server-only";

import { resolveMemberViewer } from "@/features/access/server/resolve-viewer";
import { toApiError } from "@/features/trips/server/errors";
import { createAdminClient } from "@/lib/supabase/admin";

import { hashSharePassword } from "./password";
import { createShareLinksRepository } from "./repository";
import { createShareLinkService } from "./use-cases";

/** Route context for planners managing a trip's share links, scoped to their workspace. */
export async function createShareLinksContext() {
  const viewer = await resolveMemberViewer();

  return {
    service: createShareLinkService({
      hashPassword: hashSharePassword,
      repository: createShareLinksRepository(createAdminClient(), viewer.workspaceId),
    }),
    viewer,
  };
}

/** Shared `routeHandler` options for share-link management routes. */
export const shareLinksRoute = { createContext: createShareLinksContext, mapError: toApiError } as const;

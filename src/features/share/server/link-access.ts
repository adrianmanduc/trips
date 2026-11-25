import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { createShareAccessRepository } from "./access-repository";
import { SHARE_SESSION_COOKIE, readShareSession, sessionMatchesLink, shareLinkSecret } from "./link-session";

import type { ShareLinkState } from "./link-session";
import type { Viewer } from "@/features/access/viewer";

export type LinkViewer = Extract<Viewer, { kind: "link" }>;

const linkIdSchema = z.uuid();

/**
 * The one spelling of a link id (lower case), or null when it can't be a link.
 * Postgres matches a uuid in any case, but cookie paths, throttle keys and
 * session claims compare strings: every entry point uses this spelling.
 */
export function canonicalLinkId(linkId: string): string | null {
  return linkIdSchema.safeParse(linkId).success ? linkId.toLowerCase() : null;
}

/** The link as the database has it now; looked up once per request. */
export const lookupLink = cache(async (linkId: string): Promise<ShareLinkState | null> =>
  createShareAccessRepository(createAdminClient()).lookup(linkId));

/**
 * The share-link viewer for this request, or null: needs this link's signed
 * session cookie, and the link still on, unexpired and at the session's
 * revision and level. Anything else (no cookie, tampered, rotated, disabled,
 * deleted) is no viewer, and the caller shows the gate. `linkId` must be
 * canonical. Resolved once per request.
 */
export const resolveLinkViewer = cache(async (linkId: string): Promise<LinkViewer | null> => {
  const claims = readShareSession((await cookies()).get(SHARE_SESSION_COOKIE)?.value, linkId, shareLinkSecret());

  if (!claims) {
    return null;
  }

  const link = await lookupLink(linkId);

  return link && sessionMatchesLink(claims, link)
    ? {
      accessLevel: link.accessLevel, kind: "link", linkId, tripId: link.tripId, workspaceId: link.workspaceId,
    }
    : null;
});

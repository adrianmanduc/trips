import { ACCESS_LEVEL_PERMISSIONS, WORKSPACE_ROLE_PERMISSIONS } from "./permissions";

import type { Permission, ShareAccessLevel, WorkspaceRole } from "./permissions";

/**
 * Who is asking. Every trip use-case receives a Viewer and checks it with
 * `authorize`, whichever way the request arrived (web app, share link, MCP).
 * Every viewer is bound to one workspace (the tenant); a share-link viewer is
 * further bound to one trip.
 *
 * Reserved for later: `{ kind: "mcp" }` for scoped MCP tokens, resolving to
 * a member's permissions narrowed by scope.
 */
export type Viewer =
  | { kind: "member", userId: string, workspaceId: string, role: WorkspaceRole }
  | { kind: "link", linkId: string, tripId: string, workspaceId: string, accessLevel: ShareAccessLevel };

export type MemberViewer = Extract<Viewer, { kind: "member" }>;

export function permissionsOf(viewer: Viewer): ReadonlySet<Permission> {
  return new Set(viewer.kind === "member"
    ? WORKSPACE_ROLE_PERMISSIONS[viewer.role]
    : ACCESS_LEVEL_PERMISSIONS[viewer.accessLevel]);
}

/** The user id to record as the author of a change, if any. */
export const actorOf = (viewer: Viewer): string | null => (viewer.kind === "member" ? viewer.userId : null);

import type { Database } from "@/types/database";

/**
 * The fixed vocabulary of things a viewer may do. Workspace roles and share
 * access levels map to sets of these; nothing else decides access. Plan and
 * Travel mode are layouts and never appear here.
 */
export const PERMISSIONS = [
  "trip.view",
  "trip.viewPrivate",
  "todo.setStatus",
  "trip.edit",
  "trip.create",
  "trip.share.manage",
  "trip.export.full",
  "trip.delete",
  // Looking places up with Google, which is billed to the project. Members only: no share level has it,
  // and a future MCP scope must not either.
  "places.lookup",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type WorkspaceRole = Database["public"]["Enums"]["workspace_role"];
export type ShareAccessLevel = Database["public"]["Enums"]["share_access_level"];

/**
 * What each workspace role may do in its own workspace. v1 has owners and
 * admins with full rights; a SaaS can add roles (e.g. "editor" without
 * delete, "viewer") as one entry here plus one enum value.
 */
export const WORKSPACE_ROLE_PERMISSIONS: Record<WorkspaceRole, readonly Permission[]> = {
  admin: PERMISSIONS,
  owner: PERMISSIONS,
};

/**
 * What each share-link access level may do on its one trip. A future level
 * is one entry here plus one value in the `share_access_level` enum, e.g. a
 * "full_helper" level that also has `todo.setStatus`.
 */
export const ACCESS_LEVEL_PERMISSIONS: Record<ShareAccessLevel, readonly Permission[]> = {
  full: ["trip.view", "trip.viewPrivate"],
  highlights: ["trip.view"],
};

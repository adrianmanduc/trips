import { permissionsOf } from "./viewer";

import type { Permission } from "./permissions";
import type { MemberViewer, Viewer } from "./viewer";

export type AccessDecision = "allowed" | "not_found" | "forbidden";

/**
 * Decides one action on one trip. A share-link viewer is bound to its own
 * trip: anything else is "not_found", so a link never reveals that another
 * trip exists. Workspace isolation for members is enforced where the trip is
 * loaded: the repository is scoped to the viewer's workspace and the
 * database functions check it, so another workspace's trip is also
 * "not found".
 */
export function decideAccess(viewer: Viewer, permission: Permission, tripId: string | null): AccessDecision {
  if (viewer.kind === "link" && tripId !== viewer.tripId) {
    return "not_found";
  }

  return permissionsOf(viewer).has(permission) ? "allowed" : "forbidden";
}

export function can(viewer: Viewer, permission: Permission, tripId: string | null): boolean {
  return decideAccess(viewer, permission, tripId) === "allowed";
}

export class AccessDeniedError extends Error {
  constructor(public readonly reason: Exclude<AccessDecision, "allowed">) {
    super(reason === "not_found" ? "Not found" : "Forbidden");
    this.name = "AccessDeniedError";
  }
}

/** Throws `AccessDeniedError` unless the viewer may do this on this trip. */
export function authorize(viewer: Viewer, permission: Permission, tripId: string | null): void {
  const decision = decideAccess(viewer, permission, tripId);

  if (decision !== "allowed") {
    throw new AccessDeniedError(decision);
  }
}

/**
 * Workspace-level actions (list, create, import) need a member with the
 * permission; share-link viewers only ever see their one trip.
 */
export function authorizeMember(viewer: Viewer, permission: Permission): asserts viewer is MemberViewer {
  if (viewer.kind !== "member" || !permissionsOf(viewer).has(permission)) {
    throw new AccessDeniedError("forbidden");
  }
}

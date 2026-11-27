import "server-only";

import { cache } from "react";

import { ApiError } from "@/lib/api/errors";
import { HTTP_STATUS_CODES } from "@/lib/http";
import { Logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

import type { Database } from "@/types/database";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

function isAuthOutage(error: { name?: string, status?: number }): boolean {
  return error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500;
}

/**
 * Resolves the signed-in user. A missing session is a 401, but an unreachable
 * auth service is a 503, so clients do not mistake an outage for a sign-out.
 */
export async function requireUser(supabase: ServerSupabaseClient) {
  let result: Awaited<ReturnType<ServerSupabaseClient["auth"]["getUser"]>>;

  try {
    result = await supabase.auth.getUser();
  } catch (error) {
    Logger.error("Auth lookup failed", { data: { error } });
    throw new ApiError(HTTP_STATUS_CODES.SERVICE_UNAVAILABLE, "Authentication service unavailable");
  }

  if (result.error) {
    if (isAuthOutage(result.error)) {
      Logger.error("Auth lookup failed", { data: { error: result.error } });
      throw new ApiError(HTTP_STATUS_CODES.SERVICE_UNAVAILABLE, "Authentication service unavailable");
    }

    throw ApiError.unauthorized();
  }

  if (!result.data.user) {
    throw ApiError.unauthorized();
  }

  return result.data.user;
}

/**
 * Route context for signed-in API routes:
 * `routeHandler({ createContext: createAuthenticatedContext }, ...)`.
 */
export async function createAuthenticatedContext() {
  const supabase = await createClient();
  const user = await requireUser(supabase);

  return {
    supabase,
    user,
    userId: user.id,
  };
}

type WorkspaceRole = Database["public"]["Enums"]["workspace_role"];

export type Membership = {
  workspaceId: string,
  workspaceName: string,
  role: WorkspaceRole
};

/**
 * The signed-in user's workspaces, oldest membership first. A lookup failure
 * is a 503 so an outage is never mistaken for "no access".
 */
export async function getMemberships(supabase: ServerSupabaseClient): Promise<Membership[]> {
  const { data, error } = await supabase.rpc("my_workspaces");

  if (error) {
    Logger.error("Workspace lookup failed", { data: { code: error.code } });
    throw new ApiError(HTTP_STATUS_CODES.SERVICE_UNAVAILABLE, "Authorization service unavailable");
  }

  return (data ?? []).map((row) => ({ role: row.role, workspaceId: row.workspace_id, workspaceName: row.workspace_name }));
}

/**
 * The workspace a request acts in. v1 has one workspace per person, so it is
 * the first one they joined; a SaaS adds a workspace switcher here (from the
 * URL or a cookie) without changing any caller.
 */
function activeMembership(memberships: Membership[]): Membership | undefined {
  return memberships[0];
}

/**
 * The request's signed-in user and workspace, looked up once per server
 * render: a trip page's layout and the trip data it prefetches share one
 * answer (two round trips to Auth and the database, not four). React's
 * `cache` lasts one render and does nothing in route handlers, where every
 * call looks up afresh. A 401 or 503 is remembered for the render too.
 */
const requestMember = cache(async () => {
  const supabase = await createClient();
  const user = await requireUser(supabase);

  return { membership: activeMembership(await getMemberships(supabase)), supabase, user };
});

/** Resolves the signed-in member: 401 without a session, 403 for an account in no workspace. */
export async function requireMember(supabase: ServerSupabaseClient) {
  const user = await requireUser(supabase);
  const membership = activeMembership(await getMemberships(supabase));

  if (!membership) {
    throw ApiError.forbidden();
  }

  return { membership, user };
}

/**
 * Route context for member API routes and data loaders:
 * `routeHandler({ createContext: createMemberContext }, ...)`.
 */
export async function createMemberContext() {
  const { membership, supabase, user } = await requestMember();

  if (!membership) {
    throw ApiError.forbidden();
  }

  return {
    role: membership.role,
    supabase,
    user,
    userId: user.id,
    workspaceId: membership.workspaceId,
  };
}

export type MemberAccess =
  | { status: "signed-out" }
  | { status: "forbidden", email: string }
  | { status: "member", userId: string, email: string, workspaceId: string, role: WorkspaceRole };

/**
 * Access state for server-rendered pages, which render a different screen per
 * state instead of returning an error. Auth outages still throw.
 */
export async function getMemberAccess(supabase: ServerSupabaseClient): Promise<MemberAccess> {
  let user: Awaited<ReturnType<typeof requireUser>>;

  try {
    user = await requireUser(supabase);
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS_CODES.UNAUTHORIZED) {
      return { status: "signed-out" };
    }

    throw error;
  }

  return accessOf(user, activeMembership(await getMemberships(supabase)));
}

/** `getMemberAccess` for the request's own session, shared with the rest of the render (see `requestMember`). */
export async function getRequestMemberAccess(): Promise<MemberAccess> {
  try {
    const { membership, user } = await requestMember();

    return accessOf(user, membership);
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS_CODES.UNAUTHORIZED) {
      return { status: "signed-out" };
    }

    throw error;
  }
}

function accessOf(user: { id: string, email?: string }, membership: Membership | undefined): MemberAccess {
  if (!membership) {
    return { email: user.email ?? "", status: "forbidden" };
  }

  return {
    email: user.email ?? "", role: membership.role, status: "member", userId: user.id, workspaceId: membership.workspaceId,
  };
}
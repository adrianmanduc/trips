import "server-only";

import { ApiError } from "@/lib/api/errors";
import { HTTP_STATUS_CODES } from "@/lib/http";
import { Logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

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

/**
 * Whether the session's user is in `app_admins`. A lookup failure is a 503 so
 * an outage is never mistaken for "not an admin".
 */
export async function isAppAdmin(supabase: ServerSupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_app_admin");

  if (error) {
    Logger.error("Admin lookup failed", { data: { error } });
    throw new ApiError(HTTP_STATUS_CODES.SERVICE_UNAVAILABLE, "Authorization service unavailable");
  }

  return data === true;
}

/** Resolves the signed-in admin: 401 without a session, 403 for any other account. */
export async function requireAdmin(supabase: ServerSupabaseClient) {
  const user = await requireUser(supabase);

  if (!(await isAppAdmin(supabase))) {
    throw ApiError.forbidden();
  }

  return user;
}

/**
 * Route context for admin API routes and admin data loaders:
 * `routeHandler({ createContext: createAdminContext }, ...)`.
 */
export async function createAdminContext() {
  const supabase = await createClient();
  const user = await requireAdmin(supabase);

  return {
    supabase,
    user,
    userId: user.id,
  };
}

export type AdminAccess =
  | { status: "signed-out" }
  | { status: "forbidden", email: string }
  | { status: "admin", userId: string };

/**
 * Access state for server-rendered pages, which render a different screen per
 * state instead of returning an error. Auth outages still throw.
 */
export async function getAdminAccess(supabase: ServerSupabaseClient): Promise<AdminAccess> {
  let user: Awaited<ReturnType<typeof requireUser>>;

  try {
    user = await requireUser(supabase);
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS_CODES.UNAUTHORIZED) {
      return { status: "signed-out" };
    }

    throw error;
  }

  if (!(await isAppAdmin(supabase))) {
    return { email: user.email ?? "", status: "forbidden" };
  }

  return { status: "admin", userId: user.id };
}

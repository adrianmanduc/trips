import "server-only";

import { createMemberContext } from "@/features/auth/api/context";
import { createAdminClient } from "@/lib/supabase/admin";

import { createUserPreferencesRepository } from "./preferences-db";

/**
 * Account context for workspace members only: an account in no workspace
 * gets 403 before anything touches the service role. Preferences belong to
 * the person, not the workspace, so every call is scoped by the user id.
 */
export async function createAccountContext() {
  const { userId } = await createMemberContext();

  return {
    preferences: createUserPreferencesRepository(createAdminClient()),
    userId,
  };
}

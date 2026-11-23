import "server-only";

import { requireUser } from "@/features/auth/api/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { createUserPreferencesRepository } from "./preferences-db";

/**
 * Authenticated account context. Writing preferences needs the service role;
 * every call is scoped by the signed-in user's id.
 */
export async function createAccountContext() {
  const supabase = await createClient();
  const user = await requireUser(supabase);

  return {
    preferences: createUserPreferencesRepository(createAdminClient()),
    supabase,
    user,
    userId: user.id,
  };
}

import "server-only";

import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

import type { createAdminClient } from "@/lib/supabase/admin";

/**
 * A test account on the local Supabase stack, used to look at signed-in
 * pages without a Google sign-in. `.test` is a reserved domain: no mail is
 * ever sent anywhere.
 */
export const DEV_USER_EMAIL = "dev-user@trips.test";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * True only for `next dev` pointed at a Supabase stack on this machine. The
 * dev sign-in must never create users or sessions in a hosted project.
 */
export function canUseDevSignIn(): boolean {
  if (process.env.NODE_ENV !== "development") {
    return false;
  }

  try {
    return LOCAL_HOSTS.has(new URL(getSupabaseConfig().url).hostname);
  } catch {
    return false;
  }
}

type AdminClient = ReturnType<typeof createAdminClient>;

/** Finds or creates the test account and its own workspace; returns both ids. */
export async function ensureDevUser(admin: AdminClient): Promise<{ userId: string, workspaceId: string }> {
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;

  let userId = list.users.find((user) => user.email === DEV_USER_EMAIL)?.id;

  if (!userId) {
    const { data, error } = await admin.auth.admin.createUser({ email: DEV_USER_EMAIL, email_confirm: true });
    if (error) throw error;
    userId = data.user.id;
  }

  const { data: membership, error: memberError } = await admin
    .from("workspace_members").select("workspace_id").eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (memberError) throw memberError;

  if (membership) {
    return { userId, workspaceId: membership.workspace_id };
  }

  const { data: workspaceId, error: workspaceError } = await admin.rpc("create_workspace", {
    p_name: "Dev workspace", p_owner: userId,
  });
  if (workspaceError) throw workspaceError;

  return { userId, workspaceId };
}

/**
 * Signs the browser in as the test account. A one-time magic-link token is
 * generated and consumed on the server, so no password exists and nothing is
 * mailed; the session cookies are set on this response.
 */
export async function startDevSession(admin: AdminClient): Promise<void> {
  const { data, error } = await admin.auth.admin.generateLink({ email: DEV_USER_EMAIL, type: "magiclink" });
  if (error) throw error;

  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: data.properties.hashed_token, type: "magiclink",
  });
  if (verifyError) throw verifyError;
}

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { getMemberAccess } from "@/features/auth/server/context";
import { getRequestOrigin, sanitizeRedirectPath } from "@/lib/api/request";
import { Logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { routes } from "@/utils/routes";

/**
 * Supabase's answer when an unknown Google account tries to sign in while
 * sign-ups are disabled for the project: that account is not one of the trip's
 * people, the same outcome as a known account with no workspace.
 */
function isRefusedSignUp(searchParams: URLSearchParams): boolean {
  return searchParams.get("error_code") === "signup_disabled"
    || /signups? not allowed/i.test(searchParams.get("error_description") ?? "");
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Ends the session this sign-in just created: through Supabase, and if that
 * fails (a network error leaves the session in place), by dropping its
 * cookies, so an account that wasn't let in never keeps one.
 */
async function endSession(supabase: ServerClient) {
  try {
    const { error } = await supabase.auth.signOut({ scope: "local" });

    if (!error) {
      return;
    }
  } catch {
    // Falls through to removing the cookies.
  }

  const store = await cookies();

  for (const { name } of store.getAll()) {
    if (name.startsWith("sb-")) {
      store.delete(name);
    }
  }
}

/**
 * Google sign-in ends here. A workspace member goes on to `redirectTo`. Any
 * other Google account is signed straight back out, so it holds no session,
 * and is sent to the home page with `?error=no_access` ("Not authorized").
 * A cancelled or failed sign-in goes there too, with `?error=auth_callback`.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = getRequestOrigin(request);
  const code = searchParams.get("code");
  const redirectTo = sanitizeRedirectPath(searchParams.get("redirectTo"), routes.home);
  const backHome = (error: "auth_callback" | "no_access") => NextResponse.redirect(`${origin}${routes.home}?error=${error}`);

  if (!code) {
    return backHome(isRefusedSignUp(searchParams) ? "no_access" : "auth_callback");
  }

  let session: ServerClient | null = null;

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return backHome("auth_callback");
    }

    session = supabase;

    const access = await getMemberAccess(supabase);

    if (access.status === "member") {
      return NextResponse.redirect(`${origin}${redirectTo}`);
    }

    // Not one of the trip's people: end the session this sign-in just created. No address is logged.
    await endSession(supabase);
    Logger.warn("Turned away a sign-in from an account with no workspace");

    return backHome("no_access");
  } catch (exchangeError) {
    // A network or provider failure must end on a real page, not a raw 500.
    Logger.error("Failed to exchange auth code for a session", { data: { error: exchangeError } });

    // Membership couldn't be checked: whoever this is, they leave without a session.
    if (session) {
      await endSession(session).catch(() => undefined);
    }

    return backHome("auth_callback");
  }
}

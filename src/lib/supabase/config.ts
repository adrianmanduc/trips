import { appConfig } from "@/config";

/**
 * Returns the public Supabase settings, failing fast with a clear message when
 * they are missing instead of surfacing an obscure client error later.
 */
export function getSupabaseConfig() {
  const { publishableKey, url } = appConfig.supabase;

  if (!url || !publishableKey) {
    throw new Error(
      "Missing Supabase configuration: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  }

  return { publishableKey, url };
}

/**
 * The session cookies' flags. No browser code reads them (it calls the app's
 * API), so they are HttpOnly: a script injected into a page could not take the
 * long-lived refresh token. Secure wherever the site is served over HTTPS,
 * which is everywhere but local development on http://localhost.
 */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
} as const;

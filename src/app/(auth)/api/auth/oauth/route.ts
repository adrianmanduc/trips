import { getRequestOrigin, sanitizeRedirectPath } from "@/lib/api/request";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { HTTP_STATUS_CODES } from "@/lib/http";
import { Logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { routes } from "@/utils/routes";

/**
 * Starts Google sign-in: returns the provider URL the browser goes to next.
 * Provider errors are logged by code only and never sent to the browser.
 */
export const GET = routeHandler({ rateLimit: "auth" }, async ({ request }) => {
  const url = new URL(request.url);
  const redirectTo = sanitizeRedirectPath(url.searchParams.get("redirectTo"), routes.home);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    options: {
      redirectTo: `${getRequestOrigin(request)}/api/auth/callback?redirectTo=${encodeURIComponent(redirectTo)}`,
    },
    provider: "google",
  });

  if (error || !data?.url) {
    Logger.error("OAuth start failed", { data: { code: error?.code, status: error?.status } });

    return noStoreJson({ error: "Sign-in is unavailable" }, { status: HTTP_STATUS_CODES.SERVICE_UNAVAILABLE });
  }

  return noStoreJson({ url: data.url });
});

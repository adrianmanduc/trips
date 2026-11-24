import { NextResponse } from "next/server";

import { canUseDevSignIn, ensureDevUser, startDevSession } from "@/features/auth/server/dev-session";
import { seedDevTrips } from "@/features/trips/server/dev-seed";
import { getRequestOrigin, sanitizeRedirectPath } from "@/lib/api/request";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";
import { createAdminClient } from "@/lib/supabase/admin";
import { routes } from "@/utils/routes";

/**
 * `/api/dev/sign-in?redirectTo=/…`: signs in as the local test account and
 * seeds it with two trips on first use (`?reseed=1` replaces its trips with
 * fresh copies, e.g. after the local trip file changed). Exists only under
 * `next dev` against the local Supabase stack (`pnpm dev:local`); the proxy
 * already hides `/api/dev/*` in production, and this check refuses any
 * hosted project.
 */
export async function GET(request: Request) {
  if (!canUseDevSignIn()) {
    return new NextResponse(null, { status: HTTP_STATUS_CODES.NOT_FOUND });
  }

  const params = new URL(request.url).searchParams;
  const admin = createAdminClient();
  const { userId, workspaceId } = await ensureDevUser(admin);
  await seedDevTrips(admin, { kind: "member", role: "owner", userId, workspaceId }, { reseed: params.get("reseed") === "1" });
  await startDevSession(admin);

  const redirectTo = sanitizeRedirectPath(params.get("redirectTo"), routes.home);

  return NextResponse.redirect(`${getRequestOrigin(request)}${redirectTo}`);
}

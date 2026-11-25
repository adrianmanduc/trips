import { type NextRequest, NextResponse } from "next/server";

import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";
import { Logger } from "@/lib/logger";
import { decideProxyAction } from "@/lib/proxy-rules";
import { createProxyClient } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const { nextUrl } = request;
  const isDevelopment = process.env.NODE_ENV === "development";

  const { getResponse, supabase } = createProxyClient(request);

  // If the auth service is unreachable, fall back to "signed out" instead of
  // failing every request: public pages keep working and protected ones redirect.
  let isSignedIn = false;

  try {
    const { data } = await supabase.auth.getClaims();
    isSignedIn = Boolean(data?.claims);
  } catch (error) {
    Logger.error("Auth claims lookup failed in proxy", { data: { error } });
  }

  const decision = decideProxyAction({
    isDevelopment,
    isSignedIn,
    path: `${nextUrl.pathname}${nextUrl.search}`,
    pathname: nextUrl.pathname,
  });

  switch (decision.type) {
    case "not-found":
      return new NextResponse(null, { status: HTTP_STATUS_CODES.NOT_FOUND });
    case "unauthorized":
      return NextResponse.json({ error: "Authentication required" }, { status: HTTP_STATUS_CODES.UNAUTHORIZED });
    case "redirect": {
      const url = nextUrl.clone();
      url.pathname = decision.pathname;
      url.search = "";

      if (decision.redirectTo) {
        url.searchParams.set("redirectTo", decision.redirectTo);
      }

      return NextResponse.redirect(url);
    }
    default:
      return getResponse();
  }
}

export const config = {
  // The offline service worker (`/sw.js`) is a public static file: never redirected to sign-in.
  matcher: ["/((?!_next/static|_next/image|manifest.webmanifest|favicon.ico|icon.svg|robots.txt|sitemap.xml|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};

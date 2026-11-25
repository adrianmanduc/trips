import { routePrefixes, routes } from "@/utils/routes";

export type ProxyDecision =
  | { type: "next" }
  | { type: "not-found" }
  | { type: "unauthorized" }
  | { type: "redirect", pathname: string, redirectTo?: string };

type ProxyInput = {
  pathname: string,
  /** Pathname plus query string, used to come back after sign-in. */
  path: string,
  isSignedIn: boolean,
  isDevelopment: boolean
};

function isDevOnlyRoute(pathname: string) {
  return pathname.startsWith(routePrefixes.dev) || pathname.startsWith(routePrefixes.devApi);
}

function isSignInRoute(pathname: string) {
  return pathname === routes.signIn || pathname.startsWith(`${routes.signIn}/`);
}

/**
 * Routes reachable without a session. `/` renders a bare brand page when
 * signed out, and share routes do their own password check.
 */
function isPublicRoute(pathname: string, isDevelopment: boolean) {
  return (
    pathname === routes.home ||
    // The offline fallback page: static, no trip data, kept by the service worker at install.
    pathname === routes.offline ||
    isSignInRoute(pathname) ||
    pathname.startsWith(routePrefixes.authApi) ||
    pathname === routePrefixes.share.slice(0, -1) ||
    pathname.startsWith(routePrefixes.share) ||
    (isDevelopment && isDevOnlyRoute(pathname))
  );
}

/**
 * Session-presence rules applied before any page or API route runs.
 * Workspace membership is checked later, server-side, by every member page
 * and route.
 */
export function decideProxyAction({
  isDevelopment, isSignedIn, path, pathname,
}: ProxyInput): ProxyDecision {
  if (!isDevelopment && isDevOnlyRoute(pathname)) {
    return { type: "not-found" };
  }

  if (isSignedIn && isSignInRoute(pathname)) {
    return { pathname: routes.home, type: "redirect" };
  }

  if (!isSignedIn && !isPublicRoute(pathname, isDevelopment)) {
    // API callers get a status they can act on instead of an HTML redirect.
    if (pathname.startsWith(routePrefixes.api)) {
      return { type: "unauthorized" };
    }

    return { pathname: routes.signIn, redirectTo: path, type: "redirect" };
  }

  return { type: "next" };
}

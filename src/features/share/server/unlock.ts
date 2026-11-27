import "server-only";

import { NextResponse } from "next/server";

import { getClientIp } from "@/lib/api/rate-limit";
import { isSameOriginRequest } from "@/lib/api/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { routes } from "@/utils/routes";

import { SHARE_PASSWORD_LIMITS } from "../schema/requests";

import { createShareAccessRepository } from "./access-repository";
import { SHARE_RESPONSE_HEADERS } from "./headers";
import { canonicalLinkId } from "./link-access";
import {
  SHARE_SESSION_COOKIE, SHARE_SESSION_SECONDS, claimsFor, hashSource, isLinkOpen, shareLinkSecret, signShareSession
} from "./link-session";
import { verifySharePassword } from "./password";
import { allowLinkAttempt, allowSource } from "./throttle";

import type { ShareAccessRepository } from "./access-repository";
import type { ShareLinkState } from "./link-session";

/** Why the gate is shown again; the gate words each one. */
export type UnlockFailure = "password" | "throttled";

const redirectTo = (request: Request, path: string) => {
  const response = NextResponse.redirect(new URL(path, request.url), 303);

  for (const [name, value] of Object.entries(SHARE_RESPONSE_HEADERS)) {
    response.headers.set(name, value);
  }

  return response;
};

const backToGate = (request: Request, linkId: string, failure: UnlockFailure) =>
  redirectTo(request, `${routes.shareGate(linkId)}?error=${failure}`);

/** Unlock and Lock come only from this site's own gate and pages (a CSRF guard, like every other write). */
const refuseCrossSite = () => new NextResponse(null, { headers: SHARE_RESPONSE_HEADERS, status: 403 });

const sessionCookie = (linkId: string) => ({
  httpOnly: true, path: routes.shareGate(linkId), sameSite: "lax", secure: true,
}) as const;

/**
 * `POST /share/<linkId>/unlock` from the gate's form.
 *
 * Order matters: the source's site-wide allowance is counted first, before
 * the link is looked up. A link that isn't open (unknown, off, expired,
 * deleted) then fails like a wrong password, without hashing (the gate
 * already shows which links are open). For an open link the attempt is
 * counted per link and source, per link and site-wide, the password is
 * checked with argon2id, and on success this link's signed session cookie is
 * set (7 days, scoped to its path), "last opened" recorded and the trip opened.
 * `landingOf` names the page to open (the route passes today's day, saving a
 * redirect); by default the link's "today" address, which works that out.
 */
export async function unlockShareLink(
  request: Request,
  rawLinkId: string,
  repository: Pick<ShareAccessRepository, "hit" | "lookup" | "touch"> = createShareAccessRepository(createAdminClient()),
  landingOf: (link: ShareLinkState) => Promise<string> = async (link) => routes.shareTravel(link.linkId),
): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return refuseCrossSite();
  }

  const linkId = canonicalLinkId(rawLinkId);

  if (!linkId) {
    return redirectTo(request, routes.shareGate(encodeURIComponent(rawLinkId)));
  }

  const form = await request.formData().catch(() => null);
  const password = form?.get("password");

  if (typeof password !== "string" || password.length === 0 || password.length > SHARE_PASSWORD_LIMITS.max) {
    return backToGate(request, linkId, "password");
  }

  const secret = shareLinkSecret();
  const source = hashSource(getClientIp(request), secret);

  if (!(await allowSource(repository, source))) {
    return backToGate(request, linkId, "throttled");
  }

  const link = await repository.lookup(linkId);

  if (!isLinkOpen(link)) {
    return backToGate(request, linkId, "password");
  }

  if (!(await allowLinkAttempt(repository, link.linkId, source))) {
    return backToGate(request, linkId, "throttled");
  }

  if (!(await verifySharePassword(link.passwordHash, password))) {
    return backToGate(request, linkId, "password");
  }

  const response = redirectTo(request, await landingOf(link).catch(() => routes.shareTravel(linkId)));
  response.cookies.set(SHARE_SESSION_COOKIE, signShareSession(claimsFor(link), secret), {
    ...sessionCookie(linkId), maxAge: SHARE_SESSION_SECONDS,
  });
  await repository.touch(link.linkId);

  return response;
}

/** `POST /share/<linkId>/lock`: ends this browser's session for the link and shows the gate. */
export function lockShareLink(request: Request, rawLinkId: string): NextResponse {
  if (!isSameOriginRequest(request)) {
    return refuseCrossSite();
  }

  const linkId = canonicalLinkId(rawLinkId);

  if (!linkId) {
    return redirectTo(request, routes.shareGate(encodeURIComponent(rawLinkId)));
  }

  const response = redirectTo(request, routes.shareGate(linkId));
  response.cookies.set(SHARE_SESSION_COOKIE, "", { ...sessionCookie(linkId), maxAge: 0 });

  return response;
}

import "server-only";

import { NextResponse } from "next/server";

import { getClientIp } from "@/lib/api/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { routes } from "@/utils/routes";

import { SHARE_PASSWORD_LIMITS } from "../schema/requests";

import { SHARE_RESPONSE_HEADERS } from "./headers";
import { allowUnlock, createShareAccessRepository, isLinkId } from "./link-access";
import {
  SHARE_SESSION_COOKIE, SHARE_SESSION_SECONDS, claimsFor, hashSource, isLinkOpen, shareLinkSecret, signShareSession
} from "./link-session";
import { hashSharePassword, verifySharePassword } from "./password";

/** Why the gate is shown again; the gate words each one, never saying whether the link exists. */
export type UnlockFailure = "password" | "throttled";

/** A hash nobody's password matches, so an unknown link costs the same time as a wrong password. */
let decoyHash: Promise<string> | null = null;
const decoy = () => (decoyHash ??= hashSharePassword(globalThis.crypto.randomUUID()));

const redirectTo = (request: Request, path: string) => {
  const response = NextResponse.redirect(new URL(path, request.url), 303);

  for (const [name, value] of Object.entries(SHARE_RESPONSE_HEADERS)) {
    response.headers.set(name, value);
  }

  return response;
};

const backToGate = (request: Request, linkId: string, failure: UnlockFailure) =>
  redirectTo(request, `${routes.shareGate(linkId)}?error=${failure}`);

/**
 * `POST /share/<linkId>/unlock` from the gate's form. Counts the attempt
 * (link + hashed source, link, whole site), checks the password with
 * argon2id, and on success sets this link's signed session cookie (7 days,
 * scoped to its path), records "last opened" and opens the trip. Every
 * failure returns to the gate with the same wording, whether the link is
 * wrong, off, deleted or the password is.
 */
export async function unlockShareLink(request: Request, linkId: string): Promise<NextResponse> {
  if (!isLinkId(linkId)) {
    return redirectTo(request, routes.shareGate(linkId));
  }

  const form = await request.formData().catch(() => null);
  const password = form?.get("password");

  if (typeof password !== "string" || password.length === 0 || password.length > SHARE_PASSWORD_LIMITS.max) {
    return backToGate(request, linkId, "password");
  }

  const secret = shareLinkSecret();
  const repository = createShareAccessRepository(createAdminClient());

  if (!(await allowUnlock(repository, linkId, hashSource(getClientIp(request), secret)))) {
    return backToGate(request, linkId, "throttled");
  }

  const link = await repository.lookup(linkId);
  const matches = isLinkOpen(link)
    ? await verifySharePassword(link.passwordHash, password)
    : await verifySharePassword(await decoy(), password).then(() => false);

  if (!matches || !link) {
    return backToGate(request, linkId, "password");
  }

  const response = redirectTo(request, routes.shareTravel(linkId));
  response.cookies.set(SHARE_SESSION_COOKIE, signShareSession(claimsFor(link), secret), {
    httpOnly: true,
    maxAge: SHARE_SESSION_SECONDS,
    path: routes.shareGate(linkId),
    sameSite: "lax",
    secure: true,
  });
  await repository.touch(linkId);

  return response;
}

/** `POST /share/<linkId>/lock`: ends this browser's session for the link and shows the gate. */
export function lockShareLink(request: Request, linkId: string): NextResponse {
  const response = redirectTo(request, routes.shareGate(linkId));

  response.cookies.set(SHARE_SESSION_COOKIE, "", {
    httpOnly: true, maxAge: 0, path: routes.shareGate(linkId), sameSite: "lax", secure: true,
  });

  return response;
}

import "server-only";

import { createHash } from "node:crypto";

/**
 * A short, stable tag for the signed-in account, written into member pages so
 * the offline service worker keeps one account's pages at a time: when a page
 * of another account arrives, the previous account's pages are deleted. Not a
 * secret and not the user id itself.
 */
export function offlineAccountTag(userId: string): string {
  const digest = createHash("sha256").update(`trips-offline:${userId}`).digest("hex");

  return digest.slice(0, 32);
}

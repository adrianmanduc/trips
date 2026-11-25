import "server-only";

/** Every `/share/*` response: never indexed, never cached (also set for the path in next.config.ts). */
export const SHARE_RESPONSE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

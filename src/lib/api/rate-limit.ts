import "server-only";

import { Logger } from "@/lib/logger";

import { ApiError } from "./errors";

/**
 * Rate limiting profiles for API routes (`routeHandler({ rateLimit })`).
 * No limiter is wired up yet: `getRateLimiter` below is the place to plug one
 * in (for example your hosting platform's limiter or a Redis-based one).
 */
export const RATE_LIMIT_PROFILES = {
  /** Sign-in and OAuth start: keyed by client IP. */
  auth: { binding: "RATE_LIMIT_AUTH", limit: 10, period: 60 },
  /** Reads and frequent updates. */
  standard: { binding: "RATE_LIMIT_STANDARD", limit: 120, period: 60 },
  /** Creates, deletes and other expensive writes. */
  write: { binding: "RATE_LIMIT_WRITE", limit: 20, period: 60 },
} as const;

export type RateLimitProfile = keyof typeof RATE_LIMIT_PROFILES;

type RateLimiter = {
  limit: (options: { key: string }) => Promise<{ success: boolean }>
};

let warnedUnavailable = false;

/** Returns the limiter for a profile. Until one is plugged in, requests are not rate limited. */
function getRateLimiter(_bindingName: string): Promise<RateLimiter | undefined> {
  return Promise.resolve(undefined);
}

/**
 * The client address as Vercel reports it. Vercel sets `x-real-ip` and
 * overwrites `x-forwarded-for`, so neither can be forged by the client there.
 * Behind any other proxy, review this before trusting it.
 */
export function getClientIp(request: Request): string {
  return request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

/**
 * Throws a 429 `ApiError` when the key exceeded the profile's limit. Fails open
 * when the binding is unavailable so an infrastructure problem never blocks
 * legitimate users.
 */
export async function enforceRateLimit(
  profile: RateLimitProfile,
  key: string,
  routeName: string,
): Promise<void> {
  const { binding, period } = RATE_LIMIT_PROFILES[profile];
  const limiter = await getRateLimiter(binding);

  if (!limiter) {
    if (!warnedUnavailable) {
      warnedUnavailable = true;
      Logger.warn("Rate limiter binding unavailable; requests are not rate limited", {
        data: { binding },
      });
    }

    return;
  }

  let success: boolean;

  try {
    ({ success } = await limiter.limit({ key: `${routeName}:${key}` }));
  } catch (error) {
    Logger.error("Rate limiter failed", { data: { error } });

    return;
  }

  if (!success) {
    Logger.warn("Rate limit exceeded", { data: { profile, route: routeName } });

    throw ApiError.tooManyRequests(period);
  }
}

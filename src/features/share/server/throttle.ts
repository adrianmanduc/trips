import "server-only";

import type { ShareAccessRepository } from "./access-repository";

type Bucket = { key: string, limit: number, windowSeconds: number };
type Hit = Pick<ShareAccessRepository, "hit">;

/**
 * Unlock limits. A source (the HMAC-hashed client address) is limited across
 * the whole site first, so one client can neither run guesses across links
 * nor fill the site-wide ceiling. Then, for a link that is open: per link and
 * source (a typo or two, not a guessing run), per link (a slow distributed
 * run) and site-wide (a ceiling across links). Link keys use the link's id
 * from the database, so spelling the URL differently never resets a count.
 */
export const UNLOCK_LIMITS = {
  linkAndSource: (linkId: string, source: string): Bucket => ({ key: `unlock:${linkId}:${source}`, limit: 10, windowSeconds: 15 * 60 }),
  link: (linkId: string): Bucket => ({ key: `unlock:${linkId}`, limit: 60, windowSeconds: 60 * 60 }),
  site: (): Bucket => ({ key: "unlock:all", limit: 2000, windowSeconds: 60 * 60 }),
  source: (source: string): Bucket => ({ key: `unlock-source:${source}`, limit: 30, windowSeconds: 60 * 60 }),
} as const;

/** Counts the attempt in each bucket in turn, stopping at the first that refuses; true if all allowed it. */
async function within(repository: Hit, buckets: Bucket[]): Promise<boolean> {
  for (const { key, limit, windowSeconds } of buckets) {
    if (!(await repository.hit(key, windowSeconds, limit))) {
      return false;
    }
  }

  return true;
}

/** Any unlock attempt, before the link is even looked up: this source's site-wide allowance. */
export const allowSource = (repository: Hit, source: string) => within(repository, [UNLOCK_LIMITS.source(source)]);

/** An attempt on an open link: per link and source, per link, then site-wide. */
export const allowLinkAttempt = (repository: Hit, linkId: string, source: string) =>
  within(repository, [UNLOCK_LIMITS.linkAndSource(linkId, source), UNLOCK_LIMITS.link(linkId), UNLOCK_LIMITS.site()]);

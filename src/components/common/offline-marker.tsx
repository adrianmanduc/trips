/** Read by the offline service worker (`public/sw.js`) in each page it sees; keep the two in sync. */
export const OFFLINE_MARKER_ATTRIBUTE = "data-trips-offline";

/** A page that tells the worker to forget every kept page: sign-in, no access, the signed-out home. */
export const OFFLINE_CLEAR = "clear";

/**
 * Tells the offline service worker what to do with the page it's in:
 * `OFFLINE_CLEAR` to forget every kept page (nobody is signed in, or this
 * account has no access), or a signed-in member's account tag to keep this
 * page for that account only. Pages without a marker (a failed load, an
 * error, a skeleton) are never kept.
 */
export function OfflineMarker({ value }: { value: string }) {
  return <div hidden {...{ [OFFLINE_MARKER_ATTRIBUTE]: value }} />;
}

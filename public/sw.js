/*
 * TRIPS service worker: offline reading for workspace members.
 *
 * - The trip list (`/`) and Travel pages (`/trips/<id>/travel/**`) are fetched
 *   network-first. The page streams to the browser as usual; a copy is kept in
 *   the background, and with no network the kept copy is served (or `/offline`
 *   for a page never kept).
 * - Only complete member pages are kept: the page must carry the member's
 *   account marker (`data-trips-offline="<tag>"`), which the app renders only
 *   once the trip or list has loaded. A failed load, an error screen or a
 *   skeleton has no marker and is never kept.
 * - One account at a time: a page of another account deletes the kept pages
 *   first. A page marked `clear` (sign-in, no access, the signed-out home)
 *   deletes them all, so a session that ends any way leaves nothing readable.
 * - Build files (`/_next/static/**`) and icons are cache-first, per build
 *   version (`?v=` on the worker's URL); the two newest versions are kept so
 *   pages kept under the previous build still have their scripts.
 * - The app sends `keep` (a page it just showed), `save` (every page of a
 *   trip, with progress) and `clear` (on sign-out).
 *
 * Share links (`/share/**`), Plan pages, the API, downloads and previews are
 * never kept. Plain JavaScript with no build step; the rules at the top are
 * exported for unit tests when this file is loaded outside a service worker.
 */

/* global ServiceWorkerGlobalScope */

const VERSION = (typeof self === "object" && self.location && new URL(self.location.href).searchParams.get("v")) || "dev";
const PAGES = "trips-pages";
const STATIC_PREFIX = "trips-static-";
const STATIC = `${STATIC_PREFIX}${VERSION}`;
const OFFLINE_URL = "/offline";
const SAVED_AT = "x-trips-saved-at";
/** Which account the kept pages belong to (a response in the pages cache, never a real page). */
const ACCOUNT_KEY = "/__trips-offline-account";
const CLEAR = "clear";
/** A page kept this recently isn't fetched again for `keep`. */
const KEEP_FRESH_MS = 60_000;
/**
 * How long a Travel page with a kept copy waits for the network before the
 * copy is shown: on a connection that is up but stalled (one bar in a valley),
 * the browser's own timeout would leave the screen blank for a minute or more.
 */
const NETWORK_WAIT_MS = 4_000;
/** Build versions whose files stay cached: this one and the one before. */
const STATIC_VERSIONS_KEPT = 2;

/** A page worth keeping: the trip list or a Travel page of a trip. */
function isTripPage(pathname) {
  return pathname === "/" || /^\/trips\/[^/]+\/travel(?:\/|$)/.test(pathname);
}

/** Pages only read for their marker: sign-in says nobody may read kept pages. */
function isObservedPage(pathname) {
  return pathname === "/sign-in";
}

/** Build files whose name changes with their content, and the app's icons. */
function isStatic(pathname) {
  return pathname.startsWith("/_next/static/") || /^\/(?:icon|apple-icon|favicon)[^/]*$/.test(pathname);
}

/** A complete HTML page: not a redirect (e.g. to sign-in), an error or a file download. */
function shouldStorePage(response) {
  return (
    response.status === 200 &&
    !response.redirected &&
    response.type === "basic" &&
    (response.headers.get("content-type") || "").includes("text/html")
  );
}

/** What a page tells the worker: an account tag, `clear`, or nothing (never keep it). */
function markerOf(html) {
  const match = /data-trips-offline="([a-z0-9]+)"/.exec(html);

  return match ? match[1] : null;
}

/** One copy per page: the query string and hash don't make another page. */
function pageKey(url) {
  const parsed = new URL(url);

  return `${parsed.origin}${parsed.pathname}`;
}

if (typeof module === "object" && module && module.exports) {
  module.exports = {
    isObservedPage, isStatic, isTripPage, markerOf, pageKey, shouldStorePage,
  };
}

/** Bumped by every clear, so a save that started before it stops keeping pages. */
let generation = 0;

async function clearPages() {
  generation += 1;
  await caches.delete(PAGES);
}

/**
 * Acts on a page that came back from the network: forgets it if it's gone,
 * forgets everything if it says so, or keeps it for its account. True if kept.
 */
async function settlePage(key, response, started) {
  if (response.status === 404) {
    // A deleted trip (or one no longer shared with this member) isn't kept.
    await (await caches.open(PAGES)).delete(key);

    return false;
  }

  if (!shouldStorePage(response)) {
    return false;
  }

  const html = await response.text();
  const marker = markerOf(html);

  if (marker === CLEAR) {
    await clearPages();

    return false;
  }

  if (!marker || started !== generation) {
    return false;
  }

  let cache = await caches.open(PAGES);
  const account = await cache.match(ACCOUNT_KEY);

  if (!account || (await account.text()) !== marker) {
    // Another account's pages (or none yet): start this account's afresh.
    await caches.delete(PAGES);
    cache = await caches.open(PAGES);
    await cache.put(ACCOUNT_KEY, new Response(marker));
  }

  const headers = new Headers(response.headers);
  headers.set(SAVED_AT, String(Date.now()));
  await cache.put(key, new Response(html, { headers, status: 200, statusText: "OK" }));

  return true;
}

async function offlineFallback() {
  return (await caches.match(OFFLINE_URL)) || Response.error();
}

/**
 * The page streams to the browser at once; a copy is kept (or not) in the
 * background. A Travel page with a kept copy waits at most `NETWORK_WAIT_MS`
 * for the network, then shows the copy; a late answer still refreshes the
 * copy for next time.
 */
async function networkFirst(event) {
  const { request } = event;
  const key = pageKey(request.url);
  const started = generation;
  const network = fetch(request).then((response) => {
    event.waitUntil(settlePage(key, response.clone(), started).catch(() => false));

    return response;
  });
  const kept = isTripPage(new URL(request.url).pathname) ? await (await caches.open(PAGES)).match(key) : undefined;

  if (kept) {
    let timer;
    const waited = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), NETWORK_WAIT_MS);
    });
    const first = await Promise.race([network.catch(() => null), waited]);

    clearTimeout(timer);

    if (first) {
      return first;
    }

    // Offline, or too slow: the copy now, and let a late answer still keep a fresh copy.
    event.waitUntil(network.catch(() => null));

    return kept;
  }

  try {
    return await network;
  } catch {
    return offlineFallback();
  }
}

async function cacheFirst(event) {
  const { request } = event;
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);

  if (hit) {
    return hit;
  }

  const response = await fetch(request);

  if (response.ok && response.type === "basic") {
    event.waitUntil(cache.put(request, response.clone()).catch(() => undefined));
  }

  return response;
}

/** Fetches a page with this member's cookies and keeps it; false if it couldn't be kept. */
async function fetchAndSettle(url, started) {
  const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "text/html" } });

  return settlePage(pageKey(url), response, started);
}

function ownPage(url) {
  try {
    const parsed = new URL(url, self.location.origin);

    return parsed.origin === self.location.origin && isTripPage(parsed.pathname) ? parsed.href : null;
  } catch {
    return null;
  }
}

async function keep(url) {
  const page = ownPage(url);

  if (!page) {
    return;
  }

  const kept = await (await caches.open(PAGES)).match(pageKey(page));
  const savedAt = Number(kept?.headers.get(SAVED_AT) || 0);

  if (Date.now() - savedAt > KEEP_FRESH_MS) {
    await fetchAndSettle(page, generation).catch(() => false);
  }
}

/**
 * Keeps every page in `urls`, one at a time, reporting progress on `port`.
 * Always ends with a `done` message, even if something fails or a sign-out
 * clears everything part-way (the rest then counts as not saved).
 */
async function save(urls, port) {
  const pages = [...new Set((Array.isArray(urls) ? urls : []).map(ownPage).filter(Boolean))];
  const started = generation;
  let saved = 0;
  let tried = 0;
  let quota = false;

  try {
    for (const page of pages) {
      if (started !== generation) {
        break;
      }

      try {
        if (await fetchAndSettle(page, started)) {
          saved += 1;
        }
      } catch (error) {
        if (error && error.name === "QuotaExceededError") {
          quota = true;
          break;
        }
      }

      tried += 1;
      port?.postMessage({
        done: tried, saved, total: pages.length, type: "progress",
      });
    }
  } finally {
    port?.postMessage({
      failed: pages.length - saved, quota, saved, total: pages.length, type: "done",
    });
  }
}

if (typeof ServiceWorkerGlobalScope !== "undefined" && self instanceof ServiceWorkerGlobalScope) {
  self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(STATIC).then((cache) => cache.add(OFFLINE_URL)).then(() => self.skipWaiting()));
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
      const keys = await caches.keys();
      // Cache Storage lists caches in the order they were made: the newest builds come last.
      const keptStatic = new Set([...keys.filter((key) => key.startsWith(STATIC_PREFIX)).slice(-STATIC_VERSIONS_KEPT), STATIC]);

      await Promise.all(keys
        .filter((key) => key.startsWith("trips-") && key !== PAGES && !keptStatic.has(key))
        .map((key) => caches.delete(key)));
      await self.clients.claim();
    })());
  });

  self.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.method !== "GET" || url.origin !== self.location.origin) {
      return;
    }

    if (request.mode === "navigate" && (isTripPage(url.pathname) || isObservedPage(url.pathname))) {
      event.respondWith(networkFirst(event));
    } else if (isStatic(url.pathname)) {
      event.respondWith(cacheFirst(event));
    }
  });

  self.addEventListener("message", (event) => {
    const data = event.data || {};
    const port = event.ports && event.ports[0];

    if (data.type === "keep") {
      event.waitUntil(keep(data.url));
    } else if (data.type === "save") {
      event.waitUntil(save(data.urls, port));
    } else if (data.type === "clear") {
      event.waitUntil(clearPages().then(() => port?.postMessage({ type: "cleared" })));
    }
  });
}

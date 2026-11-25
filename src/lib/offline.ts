/**
 * Talking to the offline service worker (`public/sw.js`), which keeps a
 * member's trip pages on this device for reading without a signal. Every
 * call is best-effort: a browser without service workers (or storage) simply
 * has no offline copy.
 */

/** The worker's cache of kept pages (build files live in `trips-static-*` and hold no trip data). */
const PAGES_CACHE = "trips-pages";
const SAVED_KEY_PREFIX = "offlineSaved:";
/** How long to wait for the worker to finish installing on a first visit. */
const READY_TIMEOUT_MS = 5_000;
/** A save that reports nothing for this long is over (the worker was stopped or replaced). */
const SAVE_SILENCE_MS = 60_000;

export type SaveProgress = { done: number, total: number };
export type SaveResult = { saved: number, failed: number, total: number, quota: boolean };

function workerSupported(): boolean {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator;
}

/**
 * Registers the worker, per build: a new build gets a new worker, which keeps
 * that build's files and drops older ones. Production only: in development
 * pages change on every edit.
 */
export function registerOfflineWorker(): void {
  if (process.env.NODE_ENV !== "production" || !workerSupported()) {
    return;
  }

  const version = encodeURIComponent(process.env.NEXT_PUBLIC_BUILD_ID ?? "dev");

  navigator.serviceWorker.register(`/sw.js?v=${version}`).catch(() => undefined);
}

/** Asks the worker to keep the page just shown (it skips one kept a minute ago). */
export function keepPage(pathname: string): void {
  if (!workerSupported()) {
    return;
  }

  navigator.serviceWorker.controller?.postMessage({ type: "keep", url: pathname });
}

/**
 * Calls `onControl` when a worker starts controlling this page (a first visit
 * isn't controlled until the worker has installed), so that page is kept too.
 */
export function onWorkerControl(onControl: () => void): () => void {
  if (!workerSupported()) {
    return () => undefined;
  }

  navigator.serviceWorker.addEventListener("controllerchange", onControl);

  return () => navigator.serviceWorker.removeEventListener("controllerchange", onControl);
}

/** The active worker, waiting a few seconds for one that's still installing; null if there's none. */
async function activeWorker(): Promise<ServiceWorker | null> {
  if (!workerSupported() || !(await navigator.serviceWorker.getRegistration())) {
    return null;
  }

  const timeout = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), READY_TIMEOUT_MS);
  });
  const registration = await Promise.race([navigator.serviceWorker.ready, timeout]);

  return registration?.active ?? null;
}

/** Whether "Save for offline" can work here: a worker is registered and active (or about to be). */
export async function canSaveOffline(): Promise<boolean> {
  return (await activeWorker()) !== null;
}

/**
 * Keeps every page in `pathnames`, reporting progress. Resolves with how many
 * were kept; pages that failed (e.g. a dropped connection) are left out and
 * can be saved again later. If the worker goes quiet (stopped or replaced
 * part-way), it resolves with what was saved so far.
 */
export async function saveForOffline(pathnames: readonly string[], onProgress: (progress: SaveProgress) => void): Promise<SaveResult> {
  const worker = await activeWorker();

  if (!worker) {
    throw new Error("No offline worker");
  }

  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const total = pathnames.length;
    let saved = 0;
    let silence: ReturnType<typeof setTimeout>;

    const finish = (result: SaveResult) => {
      clearTimeout(silence);
      channel.port1.close();
      resolve(result);
    };
    const waitForWorker = () => {
      clearTimeout(silence);
      silence = setTimeout(() => finish({
        failed: total - saved, quota: false, saved, total,
      }), SAVE_SILENCE_MS);
    };

    channel.port1.onmessage = (event: MessageEvent) => {
      const data = event.data as ({ type: "progress", saved: number } & SaveProgress) | ({ type: "done" } & SaveResult);

      if (data.type === "progress") {
        saved = data.saved;
        onProgress({ done: data.done, total: data.total });
        waitForWorker();
      } else {
        finish({
          failed: data.failed, quota: data.quota, saved: data.saved, total: data.total,
        });
      }
    };

    waitForWorker();
    worker.postMessage({ type: "save", urls: pathnames }, [channel.port2]);
  });
}

/** When a trip was last saved for offline on this device, if ever (an ISO instant). */
export function offlineSavedAt(tripId: string): string | null {
  try {
    return window.localStorage.getItem(`${SAVED_KEY_PREFIX}${tripId}`);
  } catch {
    return null;
  }
}

export function setOfflineSavedAt(tripId: string, instant: string): void {
  try {
    window.localStorage.setItem(`${SAVED_KEY_PREFIX}${tripId}`, instant);
  } catch {
    // Storage blocked or full: the save itself still worked.
  }
}

/**
 * Deletes every kept page and when trips were saved, on sign-out. Pages hold
 * the whole trip, private details included, so they go with the session. The
 * worker is told too, so a save still running stops keeping pages. Build
 * files stay: they hold no trip data, and the offline page lives with them.
 */
export async function clearOfflineData(): Promise<void> {
  try {
    const keys = Object.keys(window.localStorage).filter((key) => key.startsWith(SAVED_KEY_PREFIX));

    for (const key of keys) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Storage blocked: nothing was saved there either.
  }

  try {
    if (workerSupported()) {
      navigator.serviceWorker.controller?.postMessage({ type: "clear" });
    }

    if ("caches" in window) {
      await window.caches.delete(PAGES_CACHE);
    }
  } catch {
    // Cache Storage unavailable: nothing was kept.
  }
}

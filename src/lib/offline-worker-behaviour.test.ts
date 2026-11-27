// @vitest-environment node
// A service worker has no DOM: Node's own fetch types stand in for the browser's.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  beforeEach, describe, expect, it, vi
} from "vitest";

const ORIGIN = "https://trips.example";
const source = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
const ALICE = "a11ce000a11ce000a11ce000a11ce000";
const BOB = "b0b00000b0b00000b0b00000b0b00000";

type Handler = (event: Record<string, unknown>) => void;

/** A Cache Storage that keeps responses in memory, keyed by URL, listing caches in creation order. */
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const keyOf = (request: string | Request) => new URL(typeof request === "string" ? request : request.url, ORIGIN).href;

  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);

    return {
      add: async (url: string) => {
        store.set(keyOf(url), page(`<p>offline page ${url}</p>`));
      },
      delete: async (request: string | Request) => store.delete(keyOf(request)),
      match: async (request: string | Request) => store.get(keyOf(request))?.clone(),
      put: async (request: string | Request, response: Response) => {
        store.set(keyOf(request), response);
      },
    };
  };

  return {
    delete: async (name: string) => stores.delete(name),
    keys: async () => [...stores.keys()],
    match: async (request: string | Request) => {
      for (const store of stores.values()) {
        const hit = store.get(keyOf(request));

        if (hit) {
          return hit.clone();
        }
      }

      return undefined;
    },
    open,
    stores,
  };
}

/** A same-origin response, as a browser types it ("basic"), clones included. */
class BasicResponse extends Response {
  override get type(): ResponseType {
    return "basic";
  }

  override clone(): Response {
    return Object.setPrototypeOf(super.clone(), BasicResponse.prototype) as Response;
  }
}

/** An HTML page as the server sends it. */
function page(body: string | ReadableStream, status = 200) {
  return new BasicResponse(body, { headers: { "content-type": "text/html; charset=utf-8" }, status });
}

/** A member page that loaded, for this account. */
const memberPage = (path: string, account = ALICE) => page(`<div hidden data-trips-offline="${account}"></div><h1>${path}</h1>`);

class FakeWorkerScope {
  handlers = new Map<string, Handler>();
  location: URL;
  clients = { claim: vi.fn(async () => undefined) };
  skipWaiting = vi.fn(async () => undefined);
  constructor(version: string) {
    this.location = new URL(`/sw.js?v=${version}`, ORIGIN);
  }
  addEventListener(type: string, handler: Handler) {
    this.handlers.set(type, handler);
  }
}

function loadWorker(network: (url: string) => Promise<Response>, { caches = fakeCaches(), version = "build1" } = {}) {
  const scope = new FakeWorkerScope(version);
  const fetch = vi.fn((input: string | Request) => network(typeof input === "string" ? new URL(input, ORIGIN).href : input.url));
  const background: Promise<unknown>[] = [];
  const waitUntil = (promise: Promise<unknown>) => background.push(promise);

  // Evaluates our own checked-in worker file with fakes for the browser's globals.
  new Function("self", "caches", "fetch", "ServiceWorkerGlobalScope", "module", source)(scope, caches, fetch, FakeWorkerScope, undefined);

  /** Waits for everything the worker deferred (`waitUntil`). */
  const settle = async () => {
    while (background.length > 0) {
      await Promise.all(background.splice(0));
    }
  };

  const emit = async (type: string, event: Record<string, unknown>) => {
    scope.handlers.get(type)?.({ ...event, waitUntil });
    await settle();
  };

  /** A page navigation; what the worker answered, or null if it let the browser handle it. */
  const navigate = async (path: string): Promise<Response | null> => {
    const answer: { promise: Promise<Response> | null } = { promise: null };
    const request = { method: "GET", mode: "navigate", url: `${ORIGIN}${path}` };

    scope.handlers.get("fetch")?.({ request, respondWith: (promise: Promise<Response>) => { answer.promise = promise; }, waitUntil });

    return answer.promise ? await answer.promise : null;
  };

  const kept = (path: string) => caches.stores.get("trips-pages")?.has(`${ORIGIN}${path}`) ?? false;

  return {
    caches, emit, fetch, kept, navigate, settle,
  };
}

const offline = () => Promise.reject(new TypeError("Failed to fetch"));

describe("offline worker", () => {
  let online: boolean;
  let respond: (url: string) => Response;
  let worker: ReturnType<typeof loadWorker>;

  beforeEach(async () => {
    online = true;
    respond = (url) => memberPage(new URL(url).pathname);
    worker = loadWorker((url) => (online ? Promise.resolve(respond(url)) : offline()));
    await worker.emit("install", {});
  });

  it("hands the page over while it's still streaming, and keeps a copy in the background", async () => {
    let finish: () => void = () => undefined;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(`<div hidden data-trips-offline="${ALICE}"></div>`));
        finish = () => {
          controller.enqueue(new TextEncoder().encode("<h1>Day 1</h1>"));
          controller.close();
        };
      },
    });
    respond = () => page(stream);

    // The worker answers before the body has finished: the browser gets the stream itself.
    const answer = await worker.navigate("/trips/t1/travel/days/d1");
    expect(answer?.status).toBe(200);
    expect(worker.kept("/trips/t1/travel/days/d1")).toBe(false);

    finish();
    await worker.settle();
    expect(worker.kept("/trips/t1/travel/days/d1")).toBe(true);
  });

  it("serves the kept copy when there's no connection, and the offline page for one never kept", async () => {
    await worker.navigate("/trips/t1/travel/days/d1?from=bar");
    await worker.settle();
    online = false;

    const saved = await worker.navigate("/trips/t1/travel/days/d1");
    expect(await saved?.text()).toContain("<h1>/trips/t1/travel/days/d1</h1>");
    expect(saved?.headers.get("x-trips-saved-at")).toMatch(/^\d+$/);
    expect(await (await worker.navigate("/trips/t1/travel/todos"))?.text()).toBe("<p>offline page /offline</p>");
  });

  it("shows the kept copy when the connection stalls, and still keeps the late answer", async () => {
    await worker.navigate("/trips/t1/travel/days/d1");
    await worker.settle();

    // Up but stalled: the answer comes long after anyone would wait.
    let answerLate: () => void = () => undefined;
    const stalled = loadWorker(() => new Promise<Response>((answer) => {
      answerLate = () => answer(memberPage("/trips/t1/travel/days/d1 (fresh)"));
    }), { caches: worker.caches });

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    try {
      const pending = stalled.navigate("/trips/t1/travel/days/d1");

      await vi.advanceTimersByTimeAsync(4_000);
      expect(await (await pending)?.text()).toContain("<h1>/trips/t1/travel/days/d1</h1>");
    } finally {
      vi.useRealTimers();
    }

    answerLate();
    await stalled.settle();

    const refreshed = await worker.caches.match("https://trips.example/trips/t1/travel/days/d1");
    expect(await refreshed?.text()).toContain("(fresh)");
  });

  it("never keeps a page without the member marker (a failed load, an error, a skeleton)", async () => {
    await worker.navigate("/trips/t1/travel");
    await worker.settle();
    respond = () => page("<main>Couldn't load the trip</main>");

    await worker.navigate("/trips/t1/travel");
    await worker.settle();
    online = false;

    // The good copy is still there.
    expect(await (await worker.navigate("/trips/t1/travel"))?.text()).toContain("<h1>/trips/t1/travel</h1>");
  });

  it("keeps one account's pages: another account's page deletes the previous ones", async () => {
    await worker.navigate("/trips/t1/travel");
    await worker.settle();
    respond = (url) => memberPage(new URL(url).pathname, BOB);

    await worker.navigate("/");
    await worker.settle();

    expect(worker.kept("/")).toBe(true);
    expect(worker.kept("/trips/t1/travel")).toBe(false);
  });

  it("deletes every kept page when sign-in, no access or the signed-out home shows", async () => {
    await worker.navigate("/trips/t1/travel");
    await worker.settle();
    respond = () => page("<div hidden data-trips-offline=\"clear\"></div><h1>Sign in</h1>");

    await worker.navigate("/sign-in");
    await worker.settle();

    expect(worker.kept("/trips/t1/travel")).toBe(false);
    // The offline page stays for the next time there's no signal.
    online = false;
    expect(await (await worker.navigate("/trips/t1/travel"))?.text()).toBe("<p>offline page /offline</p>");
  });

  it("forgets a page that no longer exists", async () => {
    await worker.navigate("/trips/t1/travel");
    await worker.settle();
    respond = () => page("Not found", 404);

    await worker.navigate("/trips/t1/travel");
    await worker.settle();

    expect(worker.kept("/trips/t1/travel")).toBe(false);
  });

  it("never handles share links, Plan pages or the API", async () => {
    expect(await worker.navigate("/share/l1/travel")).toBeNull();
    expect(await worker.navigate("/trips/t1/plan/settings")).toBeNull();
    expect(worker.fetch).not.toHaveBeenCalled();
  });

  it("saves every page of a trip on request with progress, skipping anything that isn't a Travel page", async () => {
    const messages: Record<string, unknown>[] = [];

    await worker.emit("message", {
      data: { type: "save", urls: ["/", "/trips/t1/travel", "/trips/t1/travel/days/d1", "/trips/t1/plan", "/share/l1/travel", "https://evil.example/trips/x/travel"] },
      ports: [{ postMessage: (message: Record<string, unknown>) => messages.push(message) }],
    });

    expect(messages.filter((message) => message.type === "progress")).toHaveLength(3);
    expect(messages.at(-1)).toEqual({
      failed: 0, quota: false, saved: 3, total: 3, type: "done",
    });
  });

  it("always reports the end of a save, counting pages that couldn't be kept", async () => {
    respond = (url) => (url.endsWith("/d2") ? page("<main>error</main>") : memberPage(new URL(url).pathname));
    const messages: Record<string, unknown>[] = [];

    await worker.emit("message", {
      data: { type: "save", urls: ["/trips/t1/travel/days/d1", "/trips/t1/travel/days/d2"] },
      ports: [{ postMessage: (message: Record<string, unknown>) => messages.push(message) }],
    });

    expect(messages.at(-1)).toMatchObject({
      failed: 1, saved: 1, total: 2, type: "done",
    });
  });

  it("on sign-out deletes the kept pages but keeps the offline page and build files", async () => {
    await worker.navigate("/trips/t1/travel");
    await worker.settle();
    await worker.emit("message", { data: { type: "clear" }, ports: [] });

    expect(await worker.caches.keys()).toEqual(["trips-static-build1"]);
  });

  it("after a deploy keeps this build's files and the previous one's, and drops older ones", async () => {
    const caches = worker.caches;
    await caches.open("trips-static-build0");
    caches.stores.delete("trips-static-build1");
    await caches.open("trips-static-build0");
    await caches.open("trips-static-build1");
    await caches.open("trips-pages-v1");

    const next = loadWorker(async (url) => memberPage(new URL(url).pathname), { caches, version: "build2" });
    await next.emit("install", {});
    await next.emit("activate", {});

    expect(await caches.keys()).toEqual(["trips-static-build1", "trips-static-build2"]);
  });
});

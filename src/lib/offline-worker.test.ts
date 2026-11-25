import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

type WorkerRules = {
  isTripPage: (pathname: string) => boolean,
  isObservedPage: (pathname: string) => boolean,
  isStatic: (pathname: string) => boolean,
  shouldStorePage: (response: Response) => boolean,
  markerOf: (html: string) => string | null,
  pageKey: (url: string) => string
};

/**
 * The worker is plain JavaScript served from public/. Outside a service worker
 * it registers nothing and only hands its rules to a CommonJS-style `module`.
 */
function loadWorkerRules(): WorkerRules {
  const source = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
  const holder = { exports: {} as WorkerRules };

  // Evaluates our own checked-in worker file, as the browser would.
  new Function("module", source)(holder);

  return holder.exports;
}

const rules = loadWorkerRules();

const html = (init: ResponseInit & { type?: ResponseType, redirected?: boolean } = {}) => {
  const response = new Response("<html></html>", { headers: { "content-type": "text/html; charset=utf-8" }, status: 200, ...init });

  Object.defineProperty(response, "type", { value: init.type ?? "basic" });
  Object.defineProperty(response, "redirected", { value: init.redirected ?? false });

  return response;
};

describe("offline worker rules", () => {
  it("keeps the trip list and Travel pages only: never Plan, share links, the API, downloads or previews", () => {
    expect(rules.isTripPage("/")).toBe(true);
    expect(rules.isTripPage("/trips/t1/travel")).toBe(true);
    expect(rules.isTripPage("/trips/t1/travel/days/d1")).toBe(true);

    expect(rules.isTripPage("/trips/t1/plan/settings")).toBe(false);
    expect(rules.isTripPage("/trips/t1/travelling")).toBe(false);
    expect(rules.isTripPage("/share/l1/travel")).toBe(false);
    expect(rules.isTripPage("/api/trips/t1")).toBe(false);
    expect(rules.isTripPage("/sign-in")).toBe(false);
    expect(rules.isTripPage("/trips/t1/export")).toBe(false);
    expect(rules.isTripPage("/trips/t1/plan/preview/highlights")).toBe(false);
  });

  it("only watches sign-in, for its marker", () => {
    expect(rules.isObservedPage("/sign-in")).toBe(true);
    expect(rules.isObservedPage("/share/l1")).toBe(false);
  });

  it("treats hashed build files and icons as static, but not the manifest", () => {
    expect(rules.isStatic("/_next/static/chunks/app.js")).toBe(true);
    expect(rules.isStatic("/icon-192.png")).toBe(true);
    expect(rules.isStatic("/manifest.webmanifest")).toBe(false);
    expect(rules.isStatic("/_next/image")).toBe(false);
    expect(rules.isStatic("/trips/t1/travel")).toBe(false);
  });

  it("stores only complete HTML pages, not redirects, errors or other files", () => {
    expect(rules.shouldStorePage(html())).toBe(true);
    expect(rules.shouldStorePage(html({ redirected: true }))).toBe(false);
    expect(rules.shouldStorePage(html({ status: 404 }))).toBe(false);
    expect(rules.shouldStorePage(html({ type: "opaqueredirect" }))).toBe(false);
    expect(rules.shouldStorePage(new Response("{}", { headers: { "content-type": "application/json" } }))).toBe(false);
  });

  it("reads the page's marker: an account tag, clear, or none", () => {
    expect(rules.markerOf("<div hidden data-trips-offline=\"0123abcd\"></div>")).toBe("0123abcd");
    expect(rules.markerOf("<div hidden data-trips-offline=\"clear\"></div>")).toBe("clear");
    expect(rules.markerOf("<main>Loading…</main>")).toBeNull();
  });

  it("keeps one copy per page, whatever the query string or hash", () => {
    expect(rules.pageKey("https://trips.example/trips/t1/travel/days/d1?x=1#todos")).toBe("https://trips.example/trips/t1/travel/days/d1");
  });
});

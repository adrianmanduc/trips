import { describe, expect, it } from "vitest";

import { siteUrlFrom } from "./config";

describe("the site's public origin", () => {
  it("is NEXT_PUBLIC_SITE_URL when set, without a trailing slash", () => {
    expect(siteUrlFrom({ NEXT_PUBLIC_SITE_URL: "https://trips.example.com/", VERCEL_PROJECT_PRODUCTION_URL: "other.vercel.app" }))
      .toBe("https://trips.example.com");
  });

  it("falls back to Vercel's production domain, never localhost, on a Vercel build without it", () => {
    expect(siteUrlFrom({ NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "trips.example.com" })).toBe("https://trips.example.com");
    expect(siteUrlFrom({ VERCEL_PROJECT_PRODUCTION_URL: "trips.example.com" })).toBe("https://trips.example.com");
  });

  it("is the local dev server elsewhere", () => {
    expect(siteUrlFrom({})).toBe("http://localhost:3090");
  });
});

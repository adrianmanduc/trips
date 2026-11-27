import { describe, expect, it } from "vitest";

import robots from "./robots";

describe("robots", () => {
  it("asks every crawler to fetch nothing, and lists no sitemap", () => {
    const { rules, sitemap } = robots();

    expect(rules).toEqual([{ disallow: "/", userAgent: "*" }]);
    expect(sitemap).toBeUndefined();
  });

  it("never names the sign-in page", () => {
    expect(JSON.stringify(robots())).not.toContain("sign-in");
  });
});

import { describe, expect, it } from "vitest";

import robots from "./robots";

describe("robots", () => {
  it("shuts AI crawlers out of the whole site and keeps member pages and APIs out for everyone", () => {
    const { rules } = robots();
    const list = Array.isArray(rules) ? rules : [rules];
    const ai = list.find((rule) => Array.isArray(rule.userAgent) && rule.userAgent.includes("GPTBot"));
    const everyone = list.find((rule) => rule.userAgent === "*");

    expect(ai?.disallow).toBe("/");
    expect(ai?.userAgent).toEqual(expect.arrayContaining(["ClaudeBot", "CCBot", "Google-Extended", "PerplexityBot", "Bytespider"]));
    expect(everyone?.disallow).toEqual(["/api/", "/dev/", "/trips/"]);
  });

  it("never names the sign-in page", () => {
    expect(JSON.stringify(robots())).not.toContain("sign-in");
  });
});

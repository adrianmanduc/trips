import { describe, expect, it } from "vitest";

import { getRequestOrigin, isSameOriginRequest, sanitizeRedirectPath } from "./request";

function makeRequest(headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/test?x=1", { headers });
}

describe("getRequestOrigin", () => {
  it("falls back to the request URL origin", () => {
    expect(getRequestOrigin(makeRequest())).toBe("http://localhost:3000");
  });

  it("prefers forwarded host and protocol", () => {
    expect(getRequestOrigin(makeRequest({
      "x-forwarded-host": "example.com",
      "x-forwarded-proto": "https",
    }))).toBe("https://example.com");
  });

  it("uses the first value of comma separated forwarded headers", () => {
    expect(getRequestOrigin(makeRequest({
      "x-forwarded-host": "example.com, internal",
      "x-forwarded-proto": "https,http",
    }))).toBe("https://example.com");
  });

  it("uses the request protocol when only the forwarded host is set", () => {
    expect(getRequestOrigin(makeRequest({ "x-forwarded-host": "example.com" }))).toBe("http://example.com");
  });
});

describe("isSameOriginRequest", () => {
  function write(headers: Record<string, string> = {}, method = "POST") {
    return new Request("http://localhost:3000/api/test", { headers, method });
  }

  it("always allows safe methods", () => {
    expect(isSameOriginRequest(new Request("http://localhost:3000/api/test"))).toBe(true);
    expect(isSameOriginRequest(write({ "sec-fetch-site": "cross-site" }, "HEAD"))).toBe(true);
  });

  it("allows writes the browser marks as same-origin", () => {
    expect(isSameOriginRequest(write({ "sec-fetch-site": "same-origin" }))).toBe(true);
  });

  it.each(["cross-site", "same-site", "none"])("rejects writes with Sec-Fetch-Site %s", (value) => {
    expect(isSameOriginRequest(write({ "sec-fetch-site": value, origin: "http://localhost:3000" }))).toBe(false);
  });

  it("falls back to a matching Origin header", () => {
    expect(isSameOriginRequest(write({ origin: "http://localhost:3000" }))).toBe(true);
    expect(isSameOriginRequest(write({ origin: "https://evil.example" }, "PATCH"))).toBe(false);
  });

  it("compares Origin with the forwarded public origin", () => {
    expect(isSameOriginRequest(write({
      origin: "https://trips.example.com",
      "x-forwarded-host": "trips.example.com",
      "x-forwarded-proto": "https",
    }))).toBe(true);
  });

  it("rejects writes without Sec-Fetch-Site or Origin", () => {
    expect(isSameOriginRequest(write())).toBe(false);
    expect(isSameOriginRequest(write({}, "DELETE"))).toBe(false);
  });
});

describe("sanitizeRedirectPath", () => {
  it("keeps same-site paths", () => {
    expect(sanitizeRedirectPath("/dashboard?a=1", "/")).toBe("/dashboard?a=1");
  });

  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "", null, undefined])(
    "rejects %s",
    (value) => {
      expect(sanitizeRedirectPath(value, "/safe")).toBe("/safe");
    },
  );
});

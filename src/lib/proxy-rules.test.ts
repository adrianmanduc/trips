import { describe, expect, it } from "vitest";

import { decideProxyAction } from "./proxy-rules";

function decide(pathname: string, isSignedIn: boolean, isDevelopment = false, search = "") {
  return decideProxyAction({
    isDevelopment,
    isSignedIn,
    path: `${pathname}${search}`,
    pathname,
  });
}

describe("decideProxyAction", () => {
  it("lets signed-out visitors see the home page instead of redirecting", () => {
    expect(decide("/", false)).toEqual({ type: "next" });
  });

  it("lets signed-in users see the home page", () => {
    expect(decide("/", true)).toEqual({ type: "next" });
  });

  it("redirects signed-out visitors on admin pages to sign-in and back", () => {
    expect(decide("/trips/abc/plan", false, false, "?tab=1")).toEqual({
      pathname: "/sign-in",
      redirectTo: "/trips/abc/plan?tab=1",
      type: "redirect",
    });
  });

  it("answers signed-out API calls with 401 rather than a redirect", () => {
    expect(decide("/api/trips", false)).toEqual({ type: "unauthorized" });
    expect(decide("/api/account/preferences", false)).toEqual({ type: "unauthorized" });
  });

  it("keeps auth API routes public", () => {
    expect(decide("/api/auth/oauth", false)).toEqual({ type: "next" });
    expect(decide("/api/auth/callback", false)).toEqual({ type: "next" });
  });

  it("keeps share routes public for guests", () => {
    expect(decide("/share/0b9c2f4e-0000-4000-8000-000000000000", false)).toEqual({ type: "next" });
    expect(decide("/share/0b9c2f4e-0000-4000-8000-000000000000/unlock", false)).toEqual({ type: "next" });
  });

  it("shows sign-in when signed out and sends signed-in users home", () => {
    expect(decide("/sign-in", false)).toEqual({ type: "next" });
    expect(decide("/sign-in", true)).toEqual({ pathname: "/", type: "redirect" });
  });

  it("does not treat look-alike paths as sign-in", () => {
    expect(decide("/sign-in-elsewhere", false)).toMatchObject({ pathname: "/sign-in", type: "redirect" });
  });

  it("has no sign-up route", () => {
    expect(decide("/sign-up", false)).toMatchObject({ pathname: "/sign-in", type: "redirect" });
  });

  it("hides development routes outside development", () => {
    expect(decide("/dev/theme-playground", true)).toEqual({ type: "not-found" });
    expect(decide("/api/dev/anything", false)).toEqual({ type: "not-found" });
    expect(decide("/dev/theme-playground", false, true)).toEqual({ type: "next" });
  });
});

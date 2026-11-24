import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { canUseDevSignIn } from "./dev-session";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const config = vi.hoisted(() => ({ url: "http://127.0.0.1:55321" }));
vi.mock("@/lib/supabase/config", () => ({ getSupabaseConfig: () => ({ publishableKey: "key", url: config.url }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  config.url = "http://127.0.0.1:55321";
});

describe("canUseDevSignIn", () => {
  it("allows next dev against the local stack", () => {
    vi.stubEnv("NODE_ENV", "development");

    expect(canUseDevSignIn()).toBe(true);
  });

  it("refuses a hosted Supabase project, even in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    config.url = "https://example.supabase.co";

    expect(canUseDevSignIn()).toBe(false);
  });

  it("refuses outside development", () => {
    vi.stubEnv("NODE_ENV", "production");

    expect(canUseDevSignIn()).toBe(false);
  });
});

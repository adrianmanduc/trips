import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { GET } from "./route";

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  exchange: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession: mocks.exchange, signOut: mocks.signOut } }),
}));
vi.mock("@/features/auth/server/context", () => ({ getMemberAccess: mocks.access }));
vi.mock("@/lib/logger", () => ({ Logger: { error: vi.fn(), warn: vi.fn() } }));

const origin = "https://trips.example.test";
const callback = (query: string) => GET(new Request(`${origin}/api/auth/callback?${query}`));
const location = async (query: string) => (await callback(query)).headers.get("location");

afterEach(() => vi.clearAllMocks());

describe("the sign-in callback", () => {
  it("lets a workspace member in, to the page they asked for", async () => {
    mocks.exchange.mockResolvedValueOnce({ error: null });
    mocks.access.mockResolvedValueOnce({ status: "member" });

    expect(await location("code=abc&redirectTo=%2Ftrips%2Fx%2Fplan")).toBe(`${origin}/trips/x/plan`);
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("signs any other Google account straight back out and sends it home as not authorized", async () => {
    mocks.exchange.mockResolvedValueOnce({ error: null });
    mocks.access.mockResolvedValueOnce({ email: "someone@example.test", status: "forbidden" });

    expect(await location("code=abc&redirectTo=%2Ftrips%2Fx%2Fplan")).toBe(`${origin}/?error=no_access`);
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("treats a sign-up the project refuses as not authorized", async () => {
    expect(await location("error=access_denied&error_code=signup_disabled")).toBe(`${origin}/?error=no_access`);
    expect(await location("error=server_error&error_description=Signups+not+allowed+for+this+instance")).toBe(`${origin}/?error=no_access`);
    expect(mocks.exchange).not.toHaveBeenCalled();
  });

  it("sends a cancelled or failed sign-in home with a retry notice", async () => {
    expect(await location("error=access_denied")).toBe(`${origin}/?error=auth_callback`);

    mocks.exchange.mockResolvedValueOnce({ error: new Error("bad code") });
    expect(await location("code=abc")).toBe(`${origin}/?error=auth_callback`);

    mocks.exchange.mockRejectedValueOnce(new Error("network"));
    expect(await location("code=abc")).toBe(`${origin}/?error=auth_callback`);
    expect(mocks.access).not.toHaveBeenCalled();
  });

  it("never sends anyone to another site", async () => {
    mocks.exchange.mockResolvedValueOnce({ error: null });
    mocks.access.mockResolvedValueOnce({ status: "member" });

    expect(await location("code=abc&redirectTo=%2F%2Fevil.example")).toBe(`${origin}/`);
  });
});

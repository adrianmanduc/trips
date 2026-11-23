import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { getAdminAccess, requireAdmin } from "./context";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ Logger: { error: vi.fn() } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

type FakeOptions = {
  user?: { id: string, email?: string } | null,
  authError?: { name?: string, status?: number },
  isAdmin?: boolean,
  rpcError?: { message: string }
};

/** Minimal stand-in for the server Supabase client: only what the guards call. */
function fakeClient({
  authError, isAdmin = false, rpcError, user = null,
}: FakeOptions) {
  const rpc = vi.fn(async () => ({ data: rpcError ? null : isAdmin, error: rpcError ?? null }));

  return {
    client: {
      auth: {
        getUser: async () => ({ data: { user }, error: authError ?? null }),
      },
      rpc,
    } as unknown as Parameters<typeof requireAdmin>[0],
    rpc,
  };
}

async function statusOf(promise: Promise<unknown>) {
  try {
    await promise;
    return "resolved";
  } catch (error) {
    return error instanceof ApiError ? error.status : "other";
  }
}

describe("requireAdmin", () => {
  it("returns the user for an app admin", async () => {
    const { client, rpc } = fakeClient({ isAdmin: true, user: { id: "admin-1" } });

    await expect(requireAdmin(client)).resolves.toMatchObject({ id: "admin-1" });
    expect(rpc).toHaveBeenCalledWith("is_app_admin");
  });

  it("rejects a signed-in account that is not an admin with 403", async () => {
    const { client } = fakeClient({ isAdmin: false, user: { id: "someone" } });

    expect(await statusOf(requireAdmin(client))).toBe(403);
  });

  it("rejects a missing session with 401 without checking membership", async () => {
    const { client, rpc } = fakeClient({ user: null });

    expect(await statusOf(requireAdmin(client))).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports an auth outage as 503, not as signed out", async () => {
    const { client } = fakeClient({ authError: { name: "AuthRetryableFetchError" } });

    expect(await statusOf(requireAdmin(client))).toBe(503);
  });

  it("reports a failed membership lookup as 503, not as forbidden", async () => {
    const { client } = fakeClient({ rpcError: { message: "boom" }, user: { id: "admin-1" } });

    expect(await statusOf(requireAdmin(client))).toBe(503);
  });
});

describe("getAdminAccess", () => {
  it("is signed-out without a session", async () => {
    const { client } = fakeClient({ user: null });

    await expect(getAdminAccess(client)).resolves.toEqual({ status: "signed-out" });
  });

  it("is forbidden for a non-admin account", async () => {
    const { client } = fakeClient({ user: { email: "guest@example.com", id: "u1" } });

    await expect(getAdminAccess(client)).resolves.toEqual({ email: "guest@example.com", status: "forbidden" });
  });

  it("is admin for an app admin", async () => {
    const { client } = fakeClient({ isAdmin: true, user: { id: "admin-1" } });

    await expect(getAdminAccess(client)).resolves.toEqual({ status: "admin", userId: "admin-1" });
  });

  it("throws on an auth outage instead of showing the signed-out page", async () => {
    const { client } = fakeClient({ authError: { status: 503 } });

    expect(await statusOf(getAdminAccess(client))).toBe(503);
  });
});

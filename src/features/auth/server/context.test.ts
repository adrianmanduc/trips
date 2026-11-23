import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { getMemberAccess, requireMember } from "./context";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ Logger: { error: vi.fn() } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const workspaceId = "0a000000-0000-4000-8000-000000000000";

type FakeOptions = {
  user?: { id: string, email?: string } | null,
  authError?: { name?: string, status?: number },
  memberships?: { workspace_id: string, role: "owner" | "admin", workspace_name: string }[],
  rpcError?: { code: string }
};

/** Minimal stand-in for the server Supabase client: only what the guards call. */
function fakeClient({
  authError, memberships = [], rpcError, user = null,
}: FakeOptions) {
  const rpc = vi.fn(async () => ({ data: rpcError ? null : memberships, error: rpcError ?? null }));

  return {
    client: {
      auth: {
        getUser: async () => ({ data: { user }, error: authError ?? null }),
      },
      rpc,
    } as unknown as Parameters<typeof requireMember>[0],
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

const owner = { role: "owner" as const, workspace_id: workspaceId, workspace_name: "Trips" };

describe("requireMember", () => {
  it("returns the user and their workspace", async () => {
    const { client, rpc } = fakeClient({ memberships: [owner], user: { id: "user-1" } });

    await expect(requireMember(client)).resolves.toMatchObject({
      membership: { role: "owner", workspaceId },
      user: { id: "user-1" },
    });
    expect(rpc).toHaveBeenCalledWith("my_workspaces");
  });

  it("uses the oldest membership while there is no workspace switcher", async () => {
    const second = { ...owner, workspace_id: "0b000000-0000-4000-8000-000000000000" };
    const { client } = fakeClient({ memberships: [owner, second], user: { id: "user-1" } });

    await expect(requireMember(client)).resolves.toMatchObject({ membership: { workspaceId } });
  });

  it("rejects a signed-in account in no workspace with 403", async () => {
    const { client } = fakeClient({ user: { id: "someone" } });

    expect(await statusOf(requireMember(client))).toBe(403);
  });

  it("rejects a missing session with 401 without looking up workspaces", async () => {
    const { client, rpc } = fakeClient({ user: null });

    expect(await statusOf(requireMember(client))).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports an auth outage as 503, not as signed out", async () => {
    const { client } = fakeClient({ authError: { name: "AuthRetryableFetchError" } });

    expect(await statusOf(requireMember(client))).toBe(503);
  });

  it("reports a failed membership lookup as 503, not as forbidden", async () => {
    const { client } = fakeClient({ rpcError: { code: "57P01" }, user: { id: "user-1" } });

    expect(await statusOf(requireMember(client))).toBe(503);
  });
});

describe("getMemberAccess", () => {
  it("is signed-out without a session", async () => {
    await expect(getMemberAccess(fakeClient({ user: null }).client)).resolves.toEqual({ status: "signed-out" });
  });

  it("is forbidden for an account in no workspace", async () => {
    const { client } = fakeClient({ user: { email: "guest@example.com", id: "u1" } });

    await expect(getMemberAccess(client)).resolves.toEqual({ email: "guest@example.com", status: "forbidden" });
  });

  it("is member for a workspace member", async () => {
    const { client } = fakeClient({ memberships: [owner], user: { email: "me@example.com", id: "user-1" } });

    await expect(getMemberAccess(client)).resolves.toEqual({
      email: "me@example.com", role: "owner", status: "member", userId: "user-1", workspaceId,
    });
  });

  it("throws on an auth outage instead of showing the signed-out page", async () => {
    expect(await statusOf(getMemberAccess(fakeClient({ authError: { status: 503 } }).client))).toBe(503);
  });
});

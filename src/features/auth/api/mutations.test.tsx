import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act, renderHook, waitFor
} from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

vi.mock("./service", () => ({ signInWithGoogle: vi.fn(), signOut: vi.fn(() => Promise.resolve({})) }));

import { useSignOut } from "./mutations";
import { signOut } from "./service";

import type { ReactNode } from "react";

const originalLocation = window.location;

afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
  window.sessionStorage.clear();
});

describe("useSignOut", () => {
  it("forgets unsaved edit drafts (they may hold private details) along with the cached data", async () => {
    const assign = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { ...originalLocation, assign } });
    // Test values only: what a draft of a hotel's private details looks like.
    window.sessionStorage.setItem("trips.draft.accommodation:stay-1", JSON.stringify({ privateDetails: [{ reference: "TEST-REF" }] }));
    const queryClient = new QueryClient();
    queryClient.setQueryData(["trip"], { title: "Cached" });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

    const { result } = renderHook(() => useSignOut(), { wrapper });
    act(() => result.current.mutate());

    await waitFor(() => expect(assign).toHaveBeenCalledOnce());
    expect(window.sessionStorage.length).toBe(0);
    expect(queryClient.getQueryData(["trip"])).toBeUndefined();
  });

  it.each([
    ["signing out works", () => Promise.resolve({})],
    ["signing out fails (e.g. offline)", () => Promise.reject(new Error("offline"))],
  ])("deletes trip pages kept for offline reading when %s", async (_label, outcome) => {
    vi.mocked(signOut).mockImplementationOnce(outcome as typeof signOut);
    Object.defineProperty(window, "location", { configurable: true, value: { ...originalLocation, assign: vi.fn() } });
    const deleted: string[] = [];
    vi.stubGlobal("caches", { delete: vi.fn(async (name: string) => deleted.push(name)) });
    window.localStorage.setItem("offlineSaved:trip-1", "2030-01-01T00:00:00Z");
    window.localStorage.setItem("todosHideDone", "true");
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

    const { result } = renderHook(() => useSignOut(), { wrapper });
    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isIdle).toBe(false));
    await waitFor(() => expect(deleted).toEqual(["trips-pages"]));
    expect(window.localStorage.getItem("offlineSaved:trip-1")).toBeNull();
    // A display preference holds no trip data and stays.
    expect(window.localStorage.getItem("todosHideDone")).toBe("true");
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act, renderHook, waitFor
} from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

vi.mock("./service", () => ({ signInWithGoogle: vi.fn(), signOut: vi.fn(() => Promise.resolve({})) }));

import { useSignOut } from "./mutations";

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
});

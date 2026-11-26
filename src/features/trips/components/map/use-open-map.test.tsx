import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act, cleanup, renderHook, waitFor
} from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { useOpenMap } from "./use-open-map";

import type { MapSettings } from "./map-settings";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({ openMap: vi.fn(), settings: null as MapSettings | null }));

vi.mock("../../api/service", () => ({ openMap: mocks.openMap }));
vi.mock("./map-settings", async () => ({
  ...await vi.importActual<object>("./map-settings"),
  useMapSettings: () => mocks.settings,
}));

const access = { google: { apiKey: "k", mapId: "m" }, provider: "google" as const };
const settings = (onDemand: boolean): MapSettings => ({
  accessPath: "/api/trips/t/map/access", lookups: false, onDemand, provider: "google",
});
const httpError = (status: number) => Object.assign(new Error(String(status)), { isAxiosError: true, response: { status } });

function render(queryClient = new QueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

  return { ...renderHook(() => useOpenMap(), { wrapper }), queryClient };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.settings = null;
});

describe("useOpenMap", () => {
  it("asks for nothing until the map is asked for, then once", async () => {
    mocks.settings = settings(true);
    mocks.openMap.mockResolvedValue(access);

    const { result } = render();

    expect(result.current.opening).toEqual({ status: "waiting" });
    expect(mocks.openMap).not.toHaveBeenCalled();

    act(() => result.current.open());

    await waitFor(() => expect(result.current.opening).toEqual({ access, status: "open" }));
    expect(mocks.openMap).toHaveBeenCalledTimes(1);
    expect(mocks.openMap).toHaveBeenCalledWith("/api/trips/t/map/access");

    act(() => result.current.open());
    expect(mocks.openMap).toHaveBeenCalledTimes(1);
  });

  it("asks at once where the map is shown with the page", async () => {
    mocks.settings = settings(false);
    mocks.openMap.mockResolvedValue(access);

    const { result } = render();

    await waitFor(() => expect(result.current.opening.status).toBe("open"));
    expect(mocks.openMap).toHaveBeenCalledTimes(1);
  });

  it("keeps what it was given while the page is open: coming back to the map asks nothing", async () => {
    mocks.settings = settings(true);
    mocks.openMap.mockResolvedValue(access);

    const first = render();

    act(() => first.result.current.open());
    await waitFor(() => expect(first.result.current.opening.status).toBe("open"));
    first.unmount();

    const again = render(first.queryClient);

    expect(again.result.current.opening).toEqual({ access, status: "open" });
    expect(mocks.openMap).toHaveBeenCalledTimes(1);
  });

  it("says when the cap is reached, and does not ask again by itself", async () => {
    mocks.settings = settings(true);
    mocks.openMap.mockRejectedValue(httpError(429));

    const first = render();

    act(() => first.result.current.open());
    await waitFor(() => expect(first.result.current.opening).toEqual({ status: "limit" }));
    first.unmount();

    const again = render(first.queryClient);

    expect(again.result.current.opening).toEqual({ status: "limit" });
    await Promise.resolve();
    expect(mocks.openMap).toHaveBeenCalledTimes(1);
  });

  it("can be asked again after a failure", async () => {
    mocks.settings = settings(true);
    mocks.openMap.mockRejectedValueOnce(httpError(500)).mockResolvedValue(access);

    const { result } = render();

    act(() => result.current.open());
    await waitFor(() => expect(result.current.opening).toEqual({ status: "failed" }));

    act(() => result.current.open());
    await waitFor(() => expect(result.current.opening.status).toBe("open"));
    expect(mocks.openMap).toHaveBeenCalledTimes(2);
  });

  it("asks for nothing when maps are not set up", () => {
    const { result } = render();

    expect(result.current.opening).toEqual({ status: "unconfigured" });
    act(() => result.current.open());
    expect(mocks.openMap).not.toHaveBeenCalled();
  });
});

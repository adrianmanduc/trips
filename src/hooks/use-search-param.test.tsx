import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useSearchParam } from "./use-search-param";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("useSearchParam", () => {
  it("reads the parameter from the address", () => {
    window.history.replaceState(null, "", "/map?day=d2&other=1");

    expect(renderHook(() => useSearchParam("day")).result.current[0]).toBe("d2");
    expect(renderHook(() => useSearchParam("place")).result.current[0]).toBeNull();
  });

  it("writes it without adding a history entry, keeping the other parameters", () => {
    window.history.replaceState(null, "", "/map?other=1");

    const { result } = renderHook(() => useSearchParam("day"));
    const entries = window.history.length;

    act(() => result.current[1]("d3"));

    expect(result.current[0]).toBe("d3");
    expect(window.location.search).toBe("?other=1&day=d3");
    expect(window.history.length).toBe(entries);

    act(() => result.current[1](null));

    expect(result.current[0]).toBeNull();
    expect(window.location.search).toBe("?other=1");
  });

  it("tells every reader of the parameter, and follows Back and Forward", () => {
    const first = renderHook(() => useSearchParam("place"));
    const second = renderHook(() => useSearchParam("place"));

    act(() => first.result.current[1]("p1"));
    expect(second.result.current[0]).toBe("p1");

    act(() => {
      window.history.replaceState(null, "", "/?place=p2");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(first.result.current[0]).toBe("p2");
  });
});

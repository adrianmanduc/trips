import { act, cleanup, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import {
  afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

import { useClientNow } from "./use-client-now";

function ServerNow() {
  const now = useClientNow(60_000);

  return <span>{now ? now.toISOString() : "none"}</span>;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-24T20:30:40Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useClientNow", () => {
  it("has no time on the server, so the first render matches the server's HTML", () => {
    expect(renderToString(<ServerNow />)).toBe("<span>none</span>");
  });

  it("gives the browser's time, rounded to the step, and moves on each step", () => {
    const { result } = renderHook(() => useClientNow(60_000));

    expect(result.current?.toISOString()).toBe("2027-01-24T20:30:00.000Z");

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(result.current?.toISOString()).toBe("2027-01-24T20:31:00.000Z");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current?.toISOString()).toBe("2027-01-24T20:32:00.000Z");
  });
});

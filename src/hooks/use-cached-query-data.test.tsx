import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act, cleanup, render, screen
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useCachedQueryData } from "./use-cached-query-data";

const key = ["trips", "detail", "t1"];

function Reader() {
  const data = useCachedQueryData<{ title: string }>(key);

  return <p>{data?.title ?? "nothing yet"}</p>;
}

afterEach(cleanup);

describe("useCachedQueryData", () => {
  it("reads cached data, follows updates, and never adds the query itself", async () => {
    const queryClient = new QueryClient();

    render(<QueryClientProvider client={queryClient}><Reader /></QueryClientProvider>);

    expect(screen.getByText("nothing yet")).not.toBeNull();
    // Reading created nothing: a HydrationBoundary would still hydrate this key at once.
    expect(queryClient.getQueryCache().find({ queryKey: key })).toBeUndefined();

    await act(async () => {
      queryClient.setQueryData(key, { title: "New Zealand" });
      // Updates are batched like React Query's own (after the current task).
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.getByText("New Zealand")).not.toBeNull();
  });
});

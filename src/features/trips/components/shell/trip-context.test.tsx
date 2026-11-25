import { cleanup, render, screen } from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { RICH_TRIP_IDS as ids } from "../../fixtures/rich-trip";
import { memberModel } from "../../fixtures/trip-test-utils";

import { TripProvider, useTripContext } from "./trip-context";

const clock = vi.hoisted(() => ({ now: null as Date | null }));

// Null stands for the server and hydration (see `useClientNow`'s own tests).
vi.mock("@/hooks/use-client-now", () => ({ useClientNow: () => clock.now }));

/** The server worked "today" out before the trip started. */
const model = { ...memberModel, today: { daysUntilStart: 1, state: "before" as const, today: "2030-02-28" } };

function Today() {
  const { days, model: { today } } = useTripContext();

  return <p>{`${today.state} ${days.find((day) => day.isToday)?.sectionId ?? "none"}`}</p>;
}

const renderToday = () => render(
  <TripProvider layout="travel" model={model} tripId={model.trip.id}>
    <Today />
  </TripProvider>,
);

afterEach(() => {
  cleanup();
  clock.now = null;
});

describe("TripProvider", () => {
  it("keeps the server's today until the browser's clock is read, so hydration matches", () => {
    renderToday();

    expect(screen.getByText("before none")).toBeTruthy();
  });

  it("works today out from the browser's clock", () => {
    // 09:00 on 2 March 2030 in Auckland.
    clock.now = new Date("2030-03-01T20:00:00Z");
    renderToday();

    expect(screen.getByText(`during ${ids.day2}`)).toBeTruthy();
  });
});

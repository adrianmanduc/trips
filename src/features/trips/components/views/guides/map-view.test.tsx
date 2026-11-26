import {
  act, cleanup, fireEvent, screen, within
} from "@testing-library/react";
import { useEffect } from "react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { projectShareable } from "../../../domain/project-trip";
import { RICH_TRIP_IDS as ids } from "../../../fixtures/rich-trip";
import {
  memberModel, renderWithTrip, stubBrowserApis, richTrip as trip
} from "../../../fixtures/trip-test-utils";
import { TripShell } from "../../shell/trip-shell";

import { MapView } from "./map-view";

import type { TripReadModel } from "../../../types";
import type { MapCanvasProps } from "../../map/map-canvas";

const mocks = vi.hoisted(() => ({
  configured: true,
  getTrip: vi.fn(),
  pathname: "/trips/t/plan/map",
  props: null as MapCanvasProps | null,
  stacked: {} as Record<string, string[]>,
  throwOnRemove: false,
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("../../../api/service", () => ({ getTrip: mocks.getTrip, listTrips: vi.fn() }));
// A stand-in map: one button per marker, so the page is tested without a map library.
vi.mock("../../map/trip-map-canvas", () => ({
  TripMapCanvas: (props: MapCanvasProps) => {
    const { markers, onMarkerClick } = props;

    mocks.props = props;
    // A map library can throw while its map is taken off the page.
    useEffect(() => () => {
      if (mocks.throwOnRemove) {
        throw new Error("the map library threw while removing its map");
      }
    }, []);

    return (
      <div data-testid="canvas">
        {markers.map((marker) => (
          <button key={marker.id} type="button" onClick={() => onMarkerClick(marker.id, mocks.stacked[marker.label] ?? [])}>{marker.label}</button>
        ))}
      </div>
    );
  },
  useMapConfigured: () => mocks.configured,
}));

stubBrowserApis();

/** The rich trip with every place pinned. */
const pinned = { ...trip, places: trip.places.map((place, index) => ({ ...place, coordinates: { lat: -44 - index / 10, lng: 168 + index / 10 } })) };
const member: TripReadModel = { ...memberModel, trip: pinned };
const viewer: TripReadModel = {
  audience: "viewer", content: "shareable", today: { state: "undated" }, trip: projectShareable(pinned),
};

function renderMap({ layout = "plan", model = member }: { layout?: "plan" | "travel", model?: TripReadModel } = {}) {
  mocks.getTrip.mockImplementation(() => new Promise(() => undefined));
  mocks.pathname = `/trips/${trip.id}/${layout}/map`;

  renderWithTrip(<TripShell layout={layout} tripId={trip.id}><MapView /></TripShell>, { model });

  return within(screen.getByRole("article"));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.configured = true;
  mocks.props = null;
  mocks.stacked = {};
  mocks.throwOnRemove = false;
});

describe("MapView", () => {
  it("hands the map every placed marker, named by number, and the drive as a dashed line", () => {
    const page = renderMap();

    expect(within(page.getByTestId("canvas")).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "1. Blue Door Cafe", "1. Harbour Kitchen", "1. Corner Bakery", "2. Cliff Lookout", "Lakefront car park", "Hotel: Lake Town", "Hill Town",
    ]);
    expect(mocks.props?.routes).toEqual([expect.objectContaining({
      color: 1, dashed: true, encodedPolyline: null, id: ids.coastDrive,
    })]);
  });

  it("filters to one day from the legend and fits the map again", () => {
    const page = renderMap();
    const legend = within(page.getByRole("group", { name: "Days on the map" }));

    expect(legend.getAllByRole("button").map((button) => button.textContent)).toEqual(["All days", "1Day 1", "2Day 2", "3Day 3"]);

    const fitted = mocks.props?.fitKey;

    fireEvent.click(legend.getByRole("button", { name: "Day 2" }));

    expect(legend.getByRole("button", { name: "Day 2" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(page.getByTestId("canvas")).getAllByRole("button").map((button) => button.textContent)).toEqual(["Hotel: Lake Town"]);
    expect(mocks.props?.routes).toEqual([]);
    expect(mocks.props?.fitKey).not.toBe(fitted);

    // The same chip again shows every day.
    fireEvent.click(legend.getByRole("button", { name: "Day 2" }));

    expect(legend.getByRole("button", { name: "All days" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("opens a card for the chosen place, linking to where the trip uses it", () => {
    const page = renderMap({ layout: "travel" });

    fireEvent.click(page.getByRole("button", { name: "Hotel: Lake Town" }));

    const card = within(page.getByRole("region", { name: "Lake Town" }));
    const base = `/trips/${trip.id}/travel`;

    expect(card.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(expect.arrayContaining([
      `${base}/days/${ids.day1}`,
      `${base}/days/${ids.day3}`,
      `${base}/accommodations#hotel-${ids.lodge}`,
      `${base}/driving#drive-${ids.coastDrive}`,
      `${base}/driving#rental-${ids.carRental}`,
    ]));
    expect(card.getByRole("link", { name: /Open in Google Maps/ }).getAttribute("target")).toBe("_blank");

    fireEvent.click(card.getByRole("button", { name: "Close" }));

    expect(page.queryByRole("region", { name: "Lake Town" })).toBeNull();
  });

  it("shows the stop number on the place card", () => {
    const page = renderMap();

    fireEvent.click(page.getByRole("button", { name: "2. Cliff Lookout" }));

    expect(within(page.getByRole("region", { name: "Cliff Lookout" })).getByText("Stop 2")).toBeTruthy();
  });

  it("offers the other pins drawn on the same spot from the card", () => {
    mocks.stacked = { "1. Blue Door Cafe": [ids.cafeB, ids.carPark] };

    const page = renderMap();

    fireEvent.click(page.getByRole("button", { name: "1. Blue Door Cafe" }));

    const card = within(page.getByRole("region", { name: "Blue Door Cafe" }));

    expect(card.getByText("Also at this spot")).toBeTruthy();
    expect(mocks.props?.selectedId).toBe(ids.cafeA);

    fireEvent.click(card.getByRole("button", { name: "Lakefront car park" }));

    // The card moves to that pin and still lists the rest of the stack.
    const next = within(page.getByRole("region", { name: "Lakefront car park" }));

    expect(mocks.props?.selectedId).toBe(ids.carPark);
    expect(next.getByRole("button", { name: "Blue Door Cafe" })).toBeTruthy();
    expect(next.getByRole("button", { name: "Harbour Kitchen" })).toBeTruthy();

    // A pin with nothing on top of it has no such list.
    fireEvent.click(page.getByRole("button", { name: "2. Cliff Lookout" }));

    expect(within(page.getByRole("region", { name: "Cliff Lookout" })).queryByText("Also at this spot")).toBeNull();
  });

  it("tells a planner in Plan how much has no location, and nobody else", () => {
    expect(renderMap().getByText(/3 places and entries have no location yet/)).toBeTruthy();
    cleanup();
    expect(renderMap({ layout: "travel" }).queryByText(/no location yet/)).toBeNull();
    cleanup();
    expect(renderMap({ model: viewer }).queryByText(/no location yet/)).toBeNull();
  });

  it("keeps places nothing uses off a share-link viewer's map", () => {
    const page = renderMap({ model: viewer });

    expect(page.queryByRole("button", { name: "Hill Town" })).toBeNull();
    expect(page.getByRole("button", { name: "2. Cliff Lookout" })).toBeTruthy();
  });

  it("says so when nothing has a location, without loading a map", () => {
    const page = renderMap({ model: { ...memberModel, trip: { ...trip, places: trip.places.map(({ coordinates: _coordinates, ...place }) => place) } } });

    expect(page.getByText("Nothing in this trip has a location on the map yet.")).toBeTruthy();
    expect(page.queryByTestId("canvas")).toBeNull();
  });

  it("falls back to a plain notice when maps aren't set up or the map fails to load", () => {
    mocks.configured = false;

    expect(renderMap().getByText("The map can't be shown right now.")).toBeTruthy();
    expect(screen.queryByTestId("canvas")).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();

    cleanup();
    mocks.configured = true;

    const page = renderMap();

    act(() => mocks.props?.onUnavailable("failed"));

    expect(page.getByText("The map can't be shown right now.")).toBeTruthy();
    expect(page.queryByTestId("canvas")).toBeNull();

    // A failed load can be tried again; maps that aren't set up offer nothing to retry.
    fireEvent.click(page.getByRole("button", { name: "Try again" }));

    expect(page.getByTestId("canvas")).toBeTruthy();

    // Nor does a refused key or a spent quota: it would fail again at once.
    act(() => mocks.props?.onUnavailable("refused"));

    expect(page.getByText("The map can't be shown right now.")).toBeTruthy();
    expect(page.queryByTestId("canvas")).toBeNull();
    expect(page.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("keeps the trip page when the map library throws as its map is removed", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = renderMap();

    mocks.throwOnRemove = true;
    act(() => mocks.props?.onUnavailable("failed"));
    logged.mockRestore();

    // The notice, with the rest of the page still there, and nothing to retry on a map that broke.
    expect(page.getByRole("heading", { name: "Map" })).toBeTruthy();
    expect(page.getByText("The map can't be shown right now.")).toBeTruthy();
    expect(page.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("fits the map for a filter, not for how many places are on it", () => {
    renderMap();

    const markerCount = mocks.props?.markers.length;
    const fitted = mocks.props?.fitKey;

    cleanup();
    // A share-link viewer's map of the same trip holds fewer places.
    renderMap({ model: viewer });

    expect(mocks.props?.markers.length).not.toBe(markerCount);
    expect(mocks.props?.fitKey).toBe(fitted);
  });
});

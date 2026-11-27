import {
  act, cleanup, fireEvent, screen, waitFor, within
} from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { RICH_TRIP_IDS as ids } from "../../../fixtures/rich-trip";
import {
  memberModel, renderWithTrip, stubBrowserApis, richTrip as trip
} from "../../../fixtures/trip-test-utils";
import { TripShell } from "../../shell/trip-shell";

import { HotelsView } from "./hotels-view";
import { RestaurantsView } from "./restaurants-view";

import type { TripReadModel } from "../../../types";
import type { MapCanvasProps } from "../../map/map-canvas";

const mocks = vi.hoisted(() => ({
  configured: true, getTrip: vi.fn(), openMap: vi.fn(), pathname: "", props: null as MapCanvasProps | null,
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("../../../api/service", () => ({
  applyTripChanges: vi.fn(), getTrip: mocks.getTrip, listTrips: vi.fn(), openMap: mocks.openMap,
}));
vi.mock("../../map/map-settings", async () => ({
  ...await vi.importActual<object>("../../map/map-settings"),
  useMapSettings: () => (mocks.configured ? {
    accessPath: "/map-access", lookups: false, onDemand: false, provider: "google",
  } : null),
}));
// A stand-in map: one button per marker.
vi.mock("../../map/trip-map-canvas", () => ({
  TripMapCanvas: (props: MapCanvasProps) => {
    const { markers, onMarkerClick } = props;

    mocks.props = props;

    return (
      <div data-testid="canvas">
        {markers.map((marker) => <button key={marker.id} type="button" onClick={() => onMarkerClick(marker.id, [])}>{marker.label}</button>)}
      </div>
    );
  },
  useMapConfigured: () => mocks.configured,
}));
stubBrowserApis();

/** The rich trip with every place pinned. */
const pinned = { ...trip, places: trip.places.map((place, index) => ({ ...place, coordinates: { lat: -44 - index / 10, lng: 168 + index / 10 } })) };
const member: TripReadModel = { ...memberModel, trip: pinned };

function renderGuide(view: React.ReactNode, page: string, model: TripReadModel = member) {
  mocks.getTrip.mockImplementation(() => new Promise(() => undefined));
  mocks.openMap.mockResolvedValue({ google: { apiKey: "k", mapId: "m" }, provider: "google" });
  mocks.pathname = `/trips/${trip.id}/plan/${page}`;
  renderWithTrip(<TripShell layout="plan" tripId={trip.id}>{view}</TripShell>, { model });

  return within(screen.getByRole("article"));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.configured = true;
  mocks.props = null;
  window.history.replaceState(null, "", "/");
});

describe("a guide's map panel", () => {
  it("waits to be asked for, even where the page's own maps load by themselves", async () => {
    const page = renderGuide(<HotelsView />, "accommodations");
    const panel = within(page.getByRole("complementary", { name: "Map of these places" }));

    // Every map shown is one counted load.
    expect(mocks.openMap).not.toHaveBeenCalled();
    fireEvent.click(panel.getByRole("button", { name: "Show map" }));

    expect(await panel.findByRole("button", { name: "Hotel: Lake Town" })).toBeTruthy();
    expect(mocks.openMap).toHaveBeenCalledTimes(1);
    expect(mocks.props).toMatchObject({ fitKey: "hotels", mapKey: "hotels" });
  });

  it("opens the hotel a pin belongs to, by naming it in the address", async () => {
    const page = renderGuide(<HotelsView />, "accommodations");

    fireEvent.click(page.getByRole("button", { name: "Show map" }));
    fireEvent.click(await page.findByRole("button", { name: "Hotel: Lake Town" }));

    expect(window.location.hash).toBe(`#hotel-${ids.lodge}`);
    expect(mocks.props?.selectedId).not.toBeNull();

    // The page follows the address: the hotel's section opens.
    act(() => window.dispatchEvent(new HashChangeEvent("hashchange")));
    await waitFor(() => expect(page.getByRole("button", { name: /Lakeside Lodge/, expanded: true })).toBeTruthy());
  });

  it("goes from a restaurant's row to its pin, asking for the map if it is not shown yet", async () => {
    const page = renderGuide(<RestaurantsView />, "restaurants");

    fireEvent.click(page.getAllByRole("button", { name: "Show Blue Door Cafe on the map" })[0]);

    await waitFor(() => expect(mocks.props?.selectedId).toBe(ids.cafeA));
    expect(mocks.openMap).toHaveBeenCalledTimes(1);
    expect(mocks.props?.focus).toEqual(pinned.places.find((place) => place.id === ids.cafeA)?.coordinates);
  });

  it("is absent when nothing on the page has a location, or maps are off", () => {
    const page = renderGuide(<HotelsView />, "accommodations", memberModel);

    expect(page.queryByRole("complementary", { name: "Map of these places" })).toBeNull();
    expect(page.queryByRole("button", { name: /on the map$/ })).toBeNull();
    cleanup();

    mocks.configured = false;
    expect(renderGuide(<HotelsView />, "accommodations").queryByRole("complementary", { name: "Map of these places" })).toBeNull();
  });
});

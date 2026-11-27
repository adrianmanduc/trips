import {
  act, cleanup, fireEvent, screen, waitFor, within
} from "@testing-library/react";
import { useEffect } from "react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { getMapFeatures } from "../../../domain/map-features";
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
  applyTripChanges: vi.fn(),
  configured: true,
  findPlaces: vi.fn(),
  getTrip: vi.fn(),
  locatePlace: vi.fn(),
  lookups: false,
  openMap: vi.fn(),
  opening: "open" as "open" | "waiting" | "opening" | "limit" | "failed",
  pathname: "/trips/t/plan/map",
  props: null as MapCanvasProps | null,
  refreshPlaces: vi.fn(),
  stacked: {} as Record<string, string[]>,
  suggestPlaces: vi.fn(),
  throwOnRemove: false,
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("../../../api/service", () => ({
  applyTripChanges: mocks.applyTripChanges,
  findPlaces: mocks.findPlaces,
  getTrip: mocks.getTrip,
  listTrips: vi.fn(),
  locatePlace: mocks.locatePlace,
  refreshPlaces: mocks.refreshPlaces,
  suggestPlaces: mocks.suggestPlaces,
}));
vi.mock("../../map/map-settings", async () => ({
  ...await vi.importActual<object>("../../map/map-settings"),
  useMapSettings: () => ({ accessPath: "/map", lookups: mocks.lookups, onDemand: true, provider: "google" }),
}));
// Where the page is with its map; the hook itself is tested in `use-open-map.test.tsx`.
vi.mock("../../map/use-open-map", () => ({
  useOpenMap: () => ({
    open: mocks.openMap,
    opening: mocks.opening === "open" ? { access: { google: { apiKey: "k", mapId: "m" }, provider: "google" }, status: "open" } : { status: mocks.opening },
  }),
}));
// A stand-in map: one button per marker, so the page is tested without a map library.
vi.mock("../../map/trip-map-canvas", () => ({
  TripMapCanvas: (props: MapCanvasProps) => {
    const { markers, onBackgroundClick, onMarkerClick } = props;

    mocks.props = props;
    // A map library can throw while its map is taken off the page.
    useEffect(() => () => {
      if (mocks.throwOnRemove) {
        throw new Error("the map library threw while removing its map");
      }
    }, []);

    return (
      <>
        <button type="button" onClick={() => onBackgroundClick({ lat: -45.5, lng: 170.25 })}>map background</button>
        <div data-testid="canvas">
          {markers.map((marker) => (
            <button key={marker.id} type="button" onClick={() => onMarkerClick(marker.id, mocks.stacked[marker.label] ?? [])}>{marker.label}</button>
          ))}
        </div>
      </>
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
  // The chosen day and place live in the address.
  window.history.replaceState(null, "", "/");
  mocks.configured = true;
  mocks.lookups = false;
  mocks.opening = "open";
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

  it("says so when nothing has a location, without loading a map, except to a planner who can place things", () => {
    const unplaced = { ...trip, places: trip.places.map(({ coordinates: _coordinates, ...place }) => place) };
    const page = renderMap({ layout: "travel", model: { ...memberModel, trip: unplaced } });

    expect(page.getByText("Nothing in this trip has a location on the map yet.")).toBeTruthy();
    expect(page.queryByTestId("canvas")).toBeNull();

    cleanup();

    // In Plan the empty map is where the first places are put.
    const plan = renderMap({ model: { ...memberModel, trip: unplaced } });

    expect(plan.getByTestId("canvas")).toBeTruthy();
    expect(plan.getByRole("heading", { name: "Missing locations" })).toBeTruthy();
  });

  it("lists what has no location by kind, for a planner in Plan only", () => {
    const page = renderMap();
    const list = within(page.getByRole("region", { name: "Missing locations" }));

    expect(list.getByText("Timeline entries (1)")).toBeTruthy();
    expect(list.getByText("Drive stops (1)")).toBeTruthy();
    expect(list.getByText("Drive starts and ends (1)")).toBeTruthy();
    expect(list.getByRole("button", { name: "Place Fruit stand on the map" })).toBeTruthy();

    cleanup();
    expect(renderMap({ layout: "travel" }).queryByRole("region", { name: "Missing locations" })).toBeNull();
  });

  it("places a drive's stop by tapping the map: a new place there, linked to the stop", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });

    const page = renderMap({ model: { ...member, versions: { [ids.stop2]: 6 } } });

    mocks.getTrip.mockResolvedValue(member);
    fireEvent.click(page.getByRole("button", { name: "Place Fruit stand on the map" }));

    // Nothing to save until a spot is picked; the other rows wait.
    expect(page.getByText("Tap the map where Fruit stand is.")).toBeTruthy();
    expect(page.getByRole("button", { name: "Save location" })).toHaveProperty("disabled", true);
    expect(page.getByRole("button", { name: "Place Airport on the map" })).toHaveProperty("disabled", true);

    fireEvent.click(page.getByRole("button", { name: "map background" }));

    // The spot wears a pin that can be dragged; dropping it elsewhere moves the spot.
    expect(page.getByRole("button", { name: "New spot for Fruit stand" })).toBeTruthy();
    act(() => mocks.props?.onMarkerDragEnd?.("placing", { lat: -44.61, lng: 168.42 }));
    fireEvent.click(page.getByRole("button", { name: "Save location" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledTimes(1));

    const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: { id: string }[] }];
    const placeId = changeSet.changes[0].id;

    expect(changeSet).toEqual({
      changes: [
        {
          entity: "place",
          fields: {
            coordinateSource: "manual", kind: "stop", lat: -44.61, lng: 168.42, name: "Fruit stand", sortOrder: pinned.places.length,
          },
          id: placeId,
          op: "create",
        },
        {
          entity: "drivingStop", expectedVersion: 6, fields: { placeId }, id: ids.stop2, op: "update",
        },
      ],
      expectedRevision: null,
    });
    await waitFor(() => expect(page.queryByRole("button", { name: "Save location" })).toBeNull());
  });

  it("moves a pin from its card, and cancelling leaves it where it was", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });

    const page = renderMap({ model: { ...member, versions: { [ids.lookout]: 2 } } });

    mocks.getTrip.mockResolvedValue(member);
    fireEvent.click(page.getByRole("button", { name: "2. Cliff Lookout" }));
    fireEvent.click(within(page.getByRole("region", { name: "Cliff Lookout" })).getByRole("button", { name: "Move pin" }));

    // The card closes and the pin itself becomes the one to drag.
    expect(page.queryByRole("region", { name: "Cliff Lookout" })).toBeNull();
    expect(page.queryByRole("button", { name: "2. Cliff Lookout" })).toBeNull();
    expect(page.getByRole("button", { name: "New spot for Cliff Lookout" })).toBeTruthy();

    fireEvent.click(page.getByRole("button", { name: "Cancel" }));

    expect(page.getByRole("button", { name: "2. Cliff Lookout" })).toBeTruthy();
    expect(mocks.applyTripChanges).not.toHaveBeenCalled();

    fireEvent.click(page.getByRole("button", { name: "2. Cliff Lookout" }));
    fireEvent.click(within(page.getByRole("region", { name: "Cliff Lookout" })).getByRole("button", { name: "Move pin" }));
    fireEvent.click(page.getByRole("button", { name: "map background" }));
    fireEvent.click(page.getByRole("button", { name: "Save location" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(trip.id, {
      changes: [{
        entity: "place", expectedVersion: 2, fields: { coordinateSource: "manual", lat: -45.5, lng: 170.25 }, id: ids.lookout, op: "update",
      }],
      expectedRevision: null,
    }));
  });

  it("offers Move pin to a planner in Plan only", () => {
    const page = renderMap({ layout: "travel" });

    fireEvent.click(page.getByRole("button", { name: "2. Cliff Lookout" }));

    expect(within(page.getByRole("region", { name: "Cliff Lookout" })).queryByRole("button", { name: "Move pin" })).toBeNull();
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

  describe("showing the map on demand", () => {
    /** The rich trip with one place still to be placed. */
    const onePlaceMissing: TripReadModel = { ...memberModel, trip: { ...pinned, places: [...pinned.places.slice(1), trip.places[0]] } };

    it("waits for Show map, with the missing list already there", () => {
      mocks.opening = "waiting";

      const page = renderMap({ model: onePlaceMissing });

      expect(page.queryByTestId("canvas")).toBeNull();
      expect(page.getByRole("heading", { name: "Missing locations" })).toBeDefined();
      expect(mocks.openMap).not.toHaveBeenCalled();

      fireEvent.click(page.getByRole("button", { name: "Show map" }));

      expect(mocks.openMap).toHaveBeenCalledTimes(1);
    });

    it("asks for the map when something is to be placed", () => {
      mocks.opening = "waiting";

      const page = renderMap({ model: onePlaceMissing });

      fireEvent.click(page.getByRole("button", { name: `Place ${trip.places[0].name} on the map` }));

      expect(mocks.openMap).toHaveBeenCalledTimes(1);
    });

    it("says when today's limit on map loads is reached, and offers no map", () => {
      mocks.opening = "limit";

      const page = renderMap({ layout: "travel", model: viewer });

      expect(page.getByText("The map has reached today's limit.")).toBeDefined();
      expect(page.queryByTestId("canvas")).toBeNull();
      expect(page.queryByRole("button", { name: "Show map" })).toBeNull();
    });

    it("offers to try again when the map could not be asked for", () => {
      mocks.opening = "failed";

      const page = renderMap();

      fireEvent.click(page.getByRole("button", { name: "Try again" }));

      expect(mocks.openMap).toHaveBeenCalledTimes(1);
    });
  });

  describe("looking places up", () => {
    const googleId = "ChIJtestPlaceId0001";
    const located = { address: "12 Hill Road, Hill Town", googlePlaceId: googleId, position: { lat: -44.612345678, lng: 168.4 } };

    it("offers no search and no lookup when the server has no key for them", () => {
      const page = renderMap();

      fireEvent.click(page.getByRole("button", { name: "Place Fruit stand on the map" }));

      expect(page.queryByRole("search")).toBeNull();
      expect(page.queryByRole("button", { name: /on Google/ })).toBeNull();
    });

    it("searches once when asked, shows the place picked, and saves it as Google's until it is moved", async () => {
      mocks.lookups = true;
      mocks.suggestPlaces.mockResolvedValueOnce([{ detail: "Hill Road, Hill Town", googlePlaceId: googleId, name: "Roadside Fruit Stall" }]);
      mocks.locatePlace.mockResolvedValueOnce(located);
      mocks.applyTripChanges.mockResolvedValue({ revision: 2 });

      const page = renderMap({ model: { ...member, versions: { [ids.stop2]: 6 } } });

      mocks.getTrip.mockResolvedValue(member);
      fireEvent.click(page.getByRole("button", { name: "Place Fruit stand on the map" }));

      // The name is ready to search for, but nothing is sent until the person asks: each search is billed.
      const box = page.getByRole("searchbox", { name: "Search Google for Fruit stand" });

      expect((box as HTMLInputElement).value).toBe("Fruit stand");
      expect(mocks.suggestPlaces).not.toHaveBeenCalled();

      fireEvent.change(box, { target: { value: "fruit stall hill town" } });
      expect(mocks.suggestPlaces).not.toHaveBeenCalled();
      fireEvent.click(page.getByRole("button", { name: "Search" }));

      const result = await page.findByRole("button", { name: /Roadside Fruit Stall/ });
      const [, search] = mocks.suggestPlaces.mock.calls[0] as [string, { sessionToken: string, text: string }];

      expect(search.text).toBe("fruit stall hill town");
      fireEvent.click(result);

      await waitFor(() => expect(page.getByText("Found Fruit stand. Drag the pin to adjust, then save.")).toBeTruthy());
      // The place picked ends the search it came from, and the map goes there.
      expect(mocks.locatePlace).toHaveBeenCalledWith(trip.id, { googlePlaceId: googleId, sessionToken: search.sessionToken });
      expect(mocks.props?.focus).toEqual(located.position);
      expect(page.getByRole("button", { name: "New spot for Fruit stand" })).toBeTruthy();

      fireEvent.click(page.getByRole("button", { name: "Save location" }));
      await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledTimes(1));

      const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: { fields: Record<string, unknown> }[] }];

      expect(changeSet.changes[0].fields).toMatchObject({
        address: "12 Hill Road, Hill Town", coordinateSource: "google_places", googlePlaceId: googleId, lat: -44.612346, lng: 168.4,
      });
    });

    it("counts a found spot as the person's own once they drag it", async () => {
      mocks.lookups = true;
      mocks.suggestPlaces.mockResolvedValueOnce([{ googlePlaceId: googleId, name: "Roadside Fruit Stall" }]);
      mocks.locatePlace.mockResolvedValueOnce(located);
      mocks.applyTripChanges.mockResolvedValue({ revision: 2 });

      const page = renderMap();

      mocks.getTrip.mockResolvedValue(member);
      fireEvent.click(page.getByRole("button", { name: "Place Fruit stand on the map" }));
      fireEvent.click(page.getByRole("button", { name: "Search" }));
      fireEvent.click(await page.findByRole("button", { name: /Roadside Fruit Stall/ }));
      await waitFor(() => expect(mocks.props?.focus).toEqual(located.position));

      act(() => mocks.props?.onMarkerDragEnd?.("placing", { lat: -44.61, lng: 168.42 }));
      fireEvent.click(page.getByRole("button", { name: "Save location" }));
      await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledTimes(1));

      const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: { fields: Record<string, unknown> }[] }];

      expect(changeSet.changes[0].fields).toMatchObject({ coordinateSource: "manual", lat: -44.61, lng: 168.42 });
      expect(changeSet.changes[0].fields).not.toHaveProperty("googlePlaceId");
    });

    it("says so when the search can't run, and the map can still be tapped", async () => {
      mocks.lookups = true;
      mocks.suggestPlaces.mockRejectedValueOnce(new Error("503"));

      const page = renderMap();

      fireEvent.click(page.getByRole("button", { name: "Place Fruit stand on the map" }));
      fireEvent.click(page.getByRole("button", { name: "Search" }));

      expect(await page.findByText("Search isn't available right now. You can still tap the map.")).toBeTruthy();
      fireEvent.click(page.getByRole("button", { name: "map background" }));
      expect(page.getByRole("button", { name: "Save location" })).toHaveProperty("disabled", false);
    });

    type Target = { type: string, placeId?: string, stopId?: string };

    /** The pinned trip with one café off the map again. */
    const unplaced: TripReadModel = {
      ...member,
      trip: { ...pinned, places: pinned.places.map(({ coordinates, ...place }) => (place.id === ids.cafeA ? place : { ...place, coordinates })) },
      versions: { [ids.cafeA]: 3, [ids.stop2]: 6 },
    };
    /** Google knows the café and the fruit stand, at one and the same place, and nothing else. */
    const answer = async (_tripId: string, targets: Target[]) => targets.map((target, index) => ({
      found: target.placeId === ids.cafeA || target.stopId === ids.stop2 ? located : null,
      index,
    }));

    it("finds everything missing in one go, and saves what was found: two records at one place share its pin", async () => {
      mocks.lookups = true;
      mocks.findPlaces.mockImplementation(answer);
      mocks.applyTripChanges.mockResolvedValue({ revision: 2 });

      const page = renderMap({ model: unplaced });

      mocks.getTrip.mockResolvedValue(unplaced);
      fireEvent.click(page.getByRole("button", { name: /^Find all \d+ locations on Google$/ }));

      expect(await page.findByText("Found 2 locations. Check them, then save.")).toBeTruthy();

      // Asked by id only, places and records alike: the server reads what to search for.
      const [, targets] = mocks.findPlaces.mock.calls[0] as [string, Target[]];

      expect(targets).toEqual(expect.arrayContaining([
        { placeId: ids.cafeA, type: "place" },
        { stopId: ids.stop2, type: "stop" },
        { drivingPlanId: ids.coastDrive, end: "origin", type: "routeEnd" },
        { itemId: ids.walk, type: "item" },
      ]));
      expect(page.getByText(`${targets.length - 2} weren't found; place them by hand.`)).toBeTruthy();
      expect(page.getAllByText("12 Hill Road, Hill Town")).toHaveLength(2);
      // Nothing is saved by looking.
      expect(mocks.applyTripChanges).not.toHaveBeenCalled();

      fireEvent.click(page.getByRole("button", { name: "Save 2 locations" }));

      await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(trip.id, {
        changes: [
          {
            entity: "place",
            expectedVersion: 3,
            fields: {
              address: "12 Hill Road, Hill Town", coordinateSource: "google_places", googlePlaceId: googleId, lat: -44.612346, lng: 168.4,
            },
            id: ids.cafeA,
            op: "update",
          },
          // The stand is the same Google place as the café: linked to it, no second place.
          {
            entity: "drivingStop", expectedVersion: 6, fields: { placeId: ids.cafeA }, id: ids.stop2, op: "update",
          },
        ],
        expectedRevision: null,
      }));
    });

    it("drops a found location the planner doesn't want", async () => {
      mocks.lookups = true;
      mocks.findPlaces.mockImplementation(answer);
      mocks.applyTripChanges.mockResolvedValue({ revision: 2 });

      const page = renderMap({ model: unplaced });

      mocks.getTrip.mockResolvedValue(unplaced);
      fireEvent.click(page.getByRole("button", { name: /^Find all \d+ locations on Google$/ }));
      fireEvent.click(await page.findByRole("button", { name: "Don't use the location found for Blue Door Cafe" }));
      fireEvent.click(page.getByRole("button", { name: "Save 1 location" }));

      // Without the café, the stand gets a place of its own there.
      await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledTimes(1));

      const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: { entity: string, op: string, id: string, fields: Record<string, unknown> }[] }];

      expect(changeSet.changes.map((change) => `${change.entity}:${change.op}`)).toEqual(["place:create", "drivingStop:update"]);
      expect(changeSet.changes[0].fields).toMatchObject({ coordinateSource: "google_places", googlePlaceId: googleId, name: "Fruit stand" });
      expect(changeSet.changes[1].fields).toEqual({ placeId: changeSet.changes[0].id });
    });

    it("saves a drive whose start and end were both found as one change, after the places it names", async () => {
      mocks.lookups = true;

      // The drive with neither end linked to a place.
      const loose: TripReadModel = {
        ...member,
        trip: {
          ...pinned,
          drivingPlans: pinned.drivingPlans.map((plan) => ({
            ...plan, destination: { text: "Lake Town" }, origin: { text: "Airport" },
          })),
        },
        versions: { [ids.coastDrive]: 5 },
      };
      const spot = (name: string, lat: number) => ({ address: name, googlePlaceId: `ChIJtest${name.replaceAll(" ", "")}0001`, position: { lat, lng: 168.4 } });

      mocks.findPlaces.mockImplementation(async (_tripId: string, targets: { type: string, end?: string }[]) => targets.map((target, index) => ({
        found: target.type === "routeEnd" ? spot(target.end === "origin" ? "Airport" : "Lake Town", target.end === "origin" ? -45 : -44.7) : null,
        index,
      })));
      mocks.applyTripChanges.mockResolvedValue({ revision: 2 });

      const page = renderMap({ model: loose });

      mocks.getTrip.mockResolvedValue(loose);
      fireEvent.click(page.getByRole("button", { name: /^Find all \d+ locations on Google$/ }));
      fireEvent.click(await page.findByRole("button", { name: "Save 2 locations" }));
      await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledTimes(1));

      const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: { entity: string, op: string, id: string, fields: Record<string, unknown> }[] }];
      const [first, second, plan] = changeSet.changes;

      // Two updates of one record in one save would make the second stale; an update before its place exists is refused.
      expect(changeSet.changes.map((change) => `${change.entity}:${change.op}`)).toEqual(["place:create", "place:create", "drivingPlan:update"]);
      expect(plan).toMatchObject({ expectedVersion: 5, fields: { destinationPlaceId: second.id, originPlaceId: first.id }, id: ids.coastDrive });
    });

    it("can discard everything found and start over", async () => {
      mocks.lookups = true;
      mocks.findPlaces.mockImplementation(answer);

      const page = renderMap({ model: unplaced });

      fireEvent.click(page.getByRole("button", { name: /^Find all \d+ locations on Google$/ }));
      await page.findByText("Found 2 locations. Check them, then save.");
      fireEvent.click(page.getByRole("button", { name: "Discard" }));

      expect(page.getByRole("button", { name: /^Find all \d+ locations on Google$/ })).toBeTruthy();
      expect(mocks.applyTripChanges).not.toHaveBeenCalled();
    });
  });

  describe("keeping Google coordinates fresh", () => {
    const fetched: TripReadModel = {
      ...member,
      trip: { ...pinned, places: pinned.places.map((place, index) => (index === 0 ? { ...place, coordinateSource: "google_places" as const } : place)) },
    };

    it("asks for a refresh when a planner opens the map of a trip with Google coordinates, until no more are due", async () => {
      mocks.lookups = true;
      mocks.refreshPlaces
        .mockResolvedValueOnce({ more: true, refreshed: 20, removed: 0 })
        .mockResolvedValueOnce({ more: false, refreshed: 3, removed: 0 });
      mocks.getTrip.mockResolvedValue(fetched);

      renderMap({ model: fetched });

      await waitFor(() => expect(mocks.refreshPlaces).toHaveBeenCalledTimes(2));
      expect(mocks.refreshPlaces).toHaveBeenCalledWith(trip.id);
    });

    it("asks for nothing in Travel, without lookups, or when no coordinates are Google's", async () => {
      mocks.lookups = true;
      renderMap({ layout: "travel", model: fetched });
      cleanup();
      renderMap();
      cleanup();
      mocks.lookups = false;
      renderMap({ model: fetched });

      await Promise.resolve();
      expect(mocks.refreshPlaces).not.toHaveBeenCalled();
    });

    it("stays quiet when the refresh fails", async () => {
      mocks.lookups = true;
      mocks.refreshPlaces.mockRejectedValueOnce(new Error("503"));

      const page = renderMap({ model: fetched });

      await waitFor(() => expect(mocks.refreshPlaces).toHaveBeenCalledTimes(1));
      expect(within(page.getByTestId("canvas")).getAllByRole("button").length).toBeGreaterThan(0);
      expect(page.queryByText("The map can't be shown right now.")).toBeNull();
    });
  });

  describe("the view lives in the address", () => {
    it("opens on the day and the place a link names", () => {
      const [dayTwoPlace] = getMapFeatures(pinned, { kind: "day", sectionId: ids.day2 }).markers;

      window.history.replaceState(null, "", `/?day=${ids.day2}&place=${dayTwoPlace.id}`);

      const page = renderMap();

      expect(within(page.getByRole("group", { name: "Days on the map" })).getByRole("button", { name: "Day 2" }).getAttribute("aria-pressed")).toBe("true");
      expect(mocks.props?.fitKey).toBe(ids.day2);
      expect(mocks.props?.selectedId).toBe(dayTwoPlace.id);
    });

    it("writes the chosen day and place to the address, replacing the entry", () => {
      const page = renderMap();
      const entries = window.history.length;

      fireEvent.click(within(page.getByRole("group", { name: "Days on the map" })).getByRole("button", { name: "Day 2" }));
      expect(new URLSearchParams(window.location.search).get("day")).toBe(ids.day2);

      fireEvent.click(within(page.getByTestId("canvas")).getAllByRole("button")[0]);
      expect(new URLSearchParams(window.location.search).get("place")).toBe(mocks.props?.selectedId);
      expect(window.history.length).toBe(entries);

      fireEvent.click(within(page.getByRole("group", { name: "Days on the map" })).getByRole("button", { name: "All days" }));
      expect(window.location.search).toBe("");
    });

    it("ignores a day or place the trip does not have", () => {
      window.history.replaceState(null, "", "/?day=nope&place=nope");
      renderMap();

      expect(mocks.props?.fitKey).toBe("all");
      expect(mocks.props?.selectedId).toBeNull();
    });
  });

  describe("managing places from the map", () => {
    it("opens a place to edit from its card, and from the list of what has no location", async () => {
      const page = renderMap();

      fireEvent.click(page.getByRole("button", { name: "2. Cliff Lookout" }));
      fireEvent.click(within(page.getByRole("region", { name: "Cliff Lookout" })).getByRole("button", { name: "Edit place" }));

      const sheet = within(await screen.findByRole("dialog"));

      expect((sheet.getByLabelText("Name") as HTMLInputElement).value).toBe("Cliff Lookout");
      cleanup();

      // A place without a location is not a pin, so it is edited from the list.
      const unplaced: TripReadModel = {
        ...member,
        trip: { ...pinned, places: pinned.places.map(({ coordinates, ...place }) => (place.id === ids.cafeA ? place : { ...place, coordinates })) },
      };
      const second = renderMap({ model: unplaced });

      fireEvent.click(second.getByRole("button", { name: "Edit Blue Door Cafe" }));
      expect((within(await screen.findByRole("dialog")).getByLabelText("Name") as HTMLInputElement).value).toBe("Blue Door Cafe");
    });

    it("adds a place from the map page", async () => {
      const page = renderMap();

      fireEvent.click(page.getByRole("button", { name: "Add place" }));
      expect(within(await screen.findByRole("dialog")).getByRole("heading", { name: "Add place" })).toBeTruthy();
    });

    it("offers none of it in Travel or to a share-link viewer", () => {
      for (const options of [{ layout: "travel" as const }, { model: viewer }]) {
        const page = renderMap(options);

        expect(page.queryByRole("button", { name: "Add place" })).toBeNull();
        fireEvent.click(within(page.getByTestId("canvas")).getAllByRole("button")[0]);
        expect(page.queryByRole("button", { name: "Edit place" })).toBeNull();
        cleanup();
      }
    });
  });
});

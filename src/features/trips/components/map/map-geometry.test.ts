import { describe, expect, it } from "vitest";

import {
  centreOf, clusterPoints, moveClearOf, stackedWith, worldPoint
} from "./map-geometry";

import type { ScreenBox, ScreenPoint } from "./map-geometry";

const box = (left: number, top: number, width: number, height: number): ScreenBox => ({
  bottom: top + height, left, right: left + width, top,
});

describe("stackedWith", () => {
  const centres = new Map<string, ScreenPoint>([
    ["cafe", { x: 100, y: 100 }],
    ["bakery", { x: 104, y: 97 }],
    ["lookout", { x: 300, y: 100 }],
    ["hotel", { x: 100, y: 119 }],
    ["edge", { x: 100, y: 120 }],
  ]);

  it("lists the other pins whose centres are closer than the stack distance, in the order given", () => {
    expect(stackedWith("cafe", centres)).toEqual(["bakery", "hotel"]);
  });

  it("is empty for a pin on its own and for a pin that is not on the map", () => {
    expect(stackedWith("lookout", centres)).toEqual([]);
    expect(stackedWith("gone", centres)).toEqual([]);
  });

  it("takes the distance to use", () => {
    expect(stackedWith("cafe", centres, 5)).toEqual([]);
    expect(stackedWith("cafe", centres, 21)).toEqual(["bakery", "hotel", "edge"]);
  });
});

describe("moveClearOf", () => {
  // A 600 × 400 map with a card over its top-left corner.
  const frame = box(0, 0, 600, 400);
  const card = box(10, 10, 300, 200);

  it("leaves a pin alone when the overlay doesn't cover it", () => {
    expect(moveClearOf(box(400, 100, 44, 44), card, frame)).toBeNull();
    // Touching the overlay's edge is not under it.
    expect(moveClearOf(box(100, 210, 44, 44), card, frame)).toBeNull();
  });

  it("moves a covered pin down past the overlay when that is the shorter way", () => {
    // 20px of the pin are under the card's bottom edge: 20 + the margin down, against 216 sideways.
    expect(moveClearOf(box(100, 190, 44, 44), card, frame)).toEqual({ x: 0, y: 36 });
  });

  it("moves it sideways past the overlay's end when that is shorter", () => {
    expect(moveClearOf(box(290, 20, 44, 44), card, frame)).toEqual({ x: 36, y: 0 });
  });

  it("moves it sideways when there is no room below", () => {
    // A card as tall as the map, as on a short phone: below would leave the map.
    const tall = box(10, 10, 300, 380);

    expect(moveClearOf(box(100, 100, 44, 44), tall, frame)).toEqual({ x: 226, y: 0 });
  });

  it("still moves it down when neither way fits inside the map", () => {
    // A card across the whole map, as on a phone.
    const across = box(0, 0, 600, 380);

    expect(moveClearOf(box(100, 100, 44, 44), across, frame)).toEqual({ x: 0, y: 296 });
  });

  it("uses the margin given", () => {
    expect(moveClearOf(box(100, 190, 44, 44), card, frame, 0)).toEqual({ x: 0, y: 20 });
  });
});

describe("centreOf", () => {
  it("is the middle of the box", () => {
    expect(centreOf(box(10, 20, 44, 44))).toEqual({ x: 32, y: 42 });
  });
});

describe("worldPoint", () => {
  it("puts the equator and the prime meridian at the centre, and doubles with each zoom", () => {
    expect(worldPoint({ lat: 0, lng: 0 }, 0)).toEqual({ x: 128, y: 128 });
    expect(worldPoint({ lat: 0, lng: 0 }, 3)).toEqual({ x: 1024, y: 1024 });
    expect(worldPoint({ lat: 0, lng: 180 }, 0).x).toBe(256);
  });

  it("puts the south below the north, further apart as the map zooms in", () => {
    const queenstown = { lat: -45.03, lng: 168.66 };
    const auckland = { lat: -36.85, lng: 174.76 };
    const apart = (zoom: number) => worldPoint(queenstown, zoom).y - worldPoint(auckland, zoom).y;

    expect(apart(5)).toBeGreaterThan(0);
    expect(apart(6)).toBeCloseTo(apart(5) * 2);
  });
});

describe("clusterPoints", () => {
  const at = (id: string, x: number, y = 0) => ({ id, x, y });

  it("groups points near the first one of a group, in the order given", () => {
    expect(clusterPoints([at("a", 0), at("b", 20), at("c", 200), at("d", 30), at("e", 210)], { distance: 36 })).toEqual([
      ["a", "b", "d"], ["c", "e"],
    ]);
  });

  it("measures from the group's first point, so a chain does not swallow the whole map", () => {
    // b is near a, c is near b but not near a.
    expect(clusterPoints([at("a", 0), at("b", 30), at("c", 60)], { distance: 36 })).toEqual([["a", "b"], ["c"]]);
  });

  it("never groups the points that must stand alone, and lets nothing join them", () => {
    expect(clusterPoints([at("chosen", 0), at("b", 5), at("c", 10)], { alone: new Set(["chosen"]), distance: 36 })).toEqual([
      ["chosen"], ["b", "c"],
    ]);
  });

  it("keeps every point exactly once", () => {
    const points = Array.from({ length: 40 }, (_unused, index) => at(`p${index}`, (index * 17) % 300, (index * 31) % 200));

    expect(clusterPoints(points).flat().sort()).toEqual(points.map((point) => point.id).sort());
    expect(clusterPoints([])).toEqual([]);
  });
});

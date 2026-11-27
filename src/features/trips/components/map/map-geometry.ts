/*
 * Screen geometry of a map's pins, in pixels. Pure, so every adapter shares
 * the same rules and they are tested without a map.
 */

export type ScreenPoint = { x: number, y: number };

/** A box on screen; a `DOMRect` is one. */
export type ScreenBox = { left: number, top: number, right: number, bottom: number };

/** Pins whose centres are closer than this overlap enough to hide one another. */
export const STACK_DISTANCE = 20;

/** The gap kept between the chosen pin and the overlay or the map's edge. */
export const CLEAR_MARGIN = 16;

export const centreOf = (box: ScreenBox): ScreenPoint => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });

/** The other pins drawn on top of (or under) the pin `id`, in the order given. */
export function stackedWith(id: string, centres: ReadonlyMap<string, ScreenPoint>, distance = STACK_DISTANCE): string[] {
  const centre = centres.get(id);

  if (!centre) {
    return [];
  }

  return [...centres].flatMap(([otherId, other]) => (
    otherId !== id && Math.hypot(other.x - centre.x, other.y - centre.y) < distance ? [otherId] : []
  ));
}

/**
 * How far a pin has to move to come out from under an overlay anchored at the
 * top of the map (the place card), or null when it is not under it. It moves
 * down past the overlay, or sideways past its end when there is no room below
 * or that way is shorter; when neither fits inside the map it still moves down.
 */
export function moveClearOf(pin: ScreenBox, cover: ScreenBox, frame: ScreenBox, margin = CLEAR_MARGIN): ScreenPoint | null {
  const covered = pin.left < cover.right && pin.right > cover.left && pin.top < cover.bottom && pin.bottom > cover.top;

  if (!covered) {
    return null;
  }

  const down = cover.bottom + margin - pin.top;
  const sideways = cover.right + margin - pin.left;
  const roomBelow = pin.bottom + down <= frame.bottom - margin;
  const roomBeside = pin.right + sideways <= frame.right - margin;

  return roomBeside && (!roomBelow || sideways < down) ? { x: sideways, y: 0 } : { x: 0, y: down };
}

/** Pins whose centres are closer than this at the current zoom are drawn as one cluster. */
export const CLUSTER_DISTANCE = 36;

/** From this zoom in, nothing is clustered: pins still on one spot are the place card's "Also at this spot". */
export const CLUSTER_MAX_ZOOM = 14;

/**
 * Where a position is on the world map at `zoom`, in pixels (Web Mercator,
 * 256px tiles). Distances between two of these are distances on screen,
 * wherever the map is panned to.
 */
export function worldPoint(position: { lat: number, lng: number }, zoom: number): ScreenPoint {
  const scale = 256 * 2 ** zoom;
  const sine = Math.min(Math.max(Math.sin((position.lat * Math.PI) / 180), -0.9999), 0.9999);

  return {
    x: scale * (0.5 + position.lng / 360),
    y: scale * (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)),
  };
}

/**
 * Groups points that sit within `distance` of a group's first point. Points
 * are taken in the order given, so the caller puts the ones that should name
 * a cluster (the topmost pins) first. `alone` are never grouped: they come
 * back as groups of one. Every id is in exactly one group.
 */
export function clusterPoints(
  points: readonly ({ id: string } & ScreenPoint)[],
  { alone = new Set<string>(), distance = CLUSTER_DISTANCE }: { alone?: ReadonlySet<string>, distance?: number } = {},
): string[][] {
  const groups: { anchor: ScreenPoint | null, ids: string[] }[] = [];

  for (const point of points) {
    const group = alone.has(point.id)
      ? undefined
      : groups.find(({ anchor }) => anchor && Math.hypot(anchor.x - point.x, anchor.y - point.y) < distance);

    if (group) {
      group.ids.push(point.id);
    } else {
      groups.push({ anchor: alone.has(point.id) ? null : point, ids: [point.id] });
    }
  }

  return groups.map((group) => group.ids);
}

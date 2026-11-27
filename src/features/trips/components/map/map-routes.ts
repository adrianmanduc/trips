import type { MapCanvasRoute } from "./map-canvas";
import type { MapRoute } from "../../domain/map-features";

/** The trip's drives and flights as the canvas draws them; shared by every map of the trip. */
export function toCanvasRoutes(routes: readonly MapRoute[]): MapCanvasRoute[] {
  return routes.map((route) => ({
    color: route.color,
    dashed: route.kind === "drive" && !route.polyline,
    encodedPolyline: route.polyline,
    id: route.id,
    kind: route.kind,
    path: route.path,
  }));
}

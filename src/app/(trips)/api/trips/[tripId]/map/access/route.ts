import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/**
 * What the browser needs to draw the trip's map (the map key), asked for when
 * a map is about to be shown. Each answer is one counted map load: past the
 * application's cap it is 429 `map_limit` and no key.
 */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "standard" },
  async ({ context, params }) =>
    noStoreJson({ data: await context.service.openMap(context.viewer, uuidParam(params, "tripId")) }),
);

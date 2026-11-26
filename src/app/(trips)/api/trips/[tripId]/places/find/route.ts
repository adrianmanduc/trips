import { placesFindRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/**
 * Looks up what the trip names but has no location for yet; nothing is saved.
 * A long list arrives as many requests, so it is rate limited as a read: the
 * application's caps on lookups are what bound the cost.
 */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "standard", schema: placesFindRequestSchema },
  async ({ context, data, params }) =>
    noStoreJson({ data: await context.service.findPlaces(context.viewer, uuidParam(params, "tripId"), data.targets) }),
);

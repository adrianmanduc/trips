import { placeSuggestRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Google's suggestions for the place a planner is typing, inside the trip's countries. */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "standard", schema: placeSuggestRequestSchema },
  async ({ context, data, params }) =>
    noStoreJson({ data: await context.service.suggestPlaces(context.viewer, uuidParam(params, "tripId"), data) }),
);

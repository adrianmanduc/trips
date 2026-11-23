import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Where today falls in the trip (in the trip's time zone) and today's day when it is in progress. */
export const GET = routeHandler(
  { ...memberTripRoute, rateLimit: "standard" },
  async ({ context, params }) =>
    noStoreJson({ data: await context.service.getToday(context.viewer, uuidParam(params, "tripId")) }),
);

import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Fetches again the Google coordinates that are getting old (they may be kept for 30 days at most). */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "write" },
  async ({ context, params }) =>
    noStoreJson({ data: await context.service.refreshPlaces(context.viewer, uuidParam(params, "tripId")) }),
);

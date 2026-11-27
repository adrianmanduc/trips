import { placeLocateRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Where a Google place is: its coordinates and address. */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "write", schema: placeLocateRequestSchema },
  async ({ context, data, params }) =>
    noStoreJson({ data: await context.service.locatePlace(context.viewer, uuidParam(params, "tripId"), data) }),
);

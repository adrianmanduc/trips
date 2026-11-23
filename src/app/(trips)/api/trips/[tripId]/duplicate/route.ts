import { duplicateTripRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";

/** Copies the trip into a new, independent draft without share links. */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "write", schema: duplicateTripRequestSchema },
  async ({ context, data, params }) => {
    const result = await context.service.duplicateTrip(context.viewer, uuidParam(params, "tripId"), data);

    return noStoreJson({ data: result }, { status: HTTP_STATUS_CODES.CREATED });
  },
);

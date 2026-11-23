import { deleteTripRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** The trip as this viewer may see it, with its revision and record versions for members. */
export const GET = routeHandler(
  { ...memberTripRoute, rateLimit: "standard" },
  async ({ context, params }) =>
    noStoreJson({ data: await context.service.getTrip(context.viewer, uuidParam(params, "tripId")) }),
);

/** Deletes the trip, its content and every share link, if it is still at the confirmed revision. */
export const DELETE = routeHandler(
  { ...memberTripRoute, rateLimit: "write", schema: deleteTripRequestSchema },
  async ({ context, data, params }) => {
    await context.service.deleteTrip(context.viewer, uuidParam(params, "tripId"), data.expectedRevision);

    return noStoreJson({ data: { deleted: true } });
  },
);

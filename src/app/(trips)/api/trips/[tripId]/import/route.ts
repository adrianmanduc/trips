import { importIntoTripRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { IMPORT_MAX_BODY_BYTES } from "@/features/trips/server/limits";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/**
 * Replaces everything in the trip with a Trip JSON file's content, keeping
 * the trip itself. 409 if the trip changed since the person confirmed.
 */
export const POST = routeHandler(
  {
    ...memberTripRoute,
    maxBodyBytes: IMPORT_MAX_BODY_BYTES,
    rateLimit: "write",
    schema: importIntoTripRequestSchema,
  },
  async ({ context, data, params }) => noStoreJson({
    data: await context.service.importIntoTrip(context.viewer, uuidParam(params, "tripId"), data.document, data.expectedRevision),
  }),
);

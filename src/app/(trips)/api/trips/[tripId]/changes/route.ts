import { tripChangeSetSchema } from "@/features/trips/schema/trip-changes";
import { memberTripRoute } from "@/features/trips/server/context";
import { CHANGES_MAX_BODY_BYTES } from "@/features/trips/server/limits";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Applies one typed change set atomically; returns the new trip revision. */
export const POST = routeHandler(
  {
    ...memberTripRoute,
    maxBodyBytes: CHANGES_MAX_BODY_BYTES,
    rateLimit: "standard",
    schema: tripChangeSetSchema,
  },
  async ({ context, data, params }) =>
    noStoreJson({ data: await context.service.applyChanges(context.viewer, uuidParam(params, "tripId"), data) }),
);

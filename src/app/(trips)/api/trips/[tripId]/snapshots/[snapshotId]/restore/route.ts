import { restoreSnapshotRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/**
 * Replaces everything in the trip with the saved version, after saving the
 * trip as it is. 409 if the trip changed since the person confirmed.
 */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "write", schema: restoreSnapshotRequestSchema },
  async ({ context, data, params }) => noStoreJson({
    data: await context.service.restoreSnapshot(
      context.viewer,
      uuidParam(params, "tripId"),
      uuidParam(params, "snapshotId"),
      data.expectedRevision,
    ),
  }),
);

import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Deletes a saved version. */
export const DELETE = routeHandler(
  { ...memberTripRoute, rateLimit: "write" },
  async ({ context, params }) => {
    await context.service.deleteSnapshot(context.viewer, uuidParam(params, "tripId"), uuidParam(params, "snapshotId"));

    return noStoreJson({ data: null });
  },
);

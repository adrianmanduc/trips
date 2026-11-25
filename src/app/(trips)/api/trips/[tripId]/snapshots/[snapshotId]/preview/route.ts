import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** What restoring the saved version would bring back, next to the trip as it is now. */
export const GET = routeHandler(
  { ...memberTripRoute, rateLimit: "standard" },
  async ({ context, params }) => noStoreJson({
    data: await context.service.previewRestore(context.viewer, uuidParam(params, "tripId"), uuidParam(params, "snapshotId")),
  }),
);

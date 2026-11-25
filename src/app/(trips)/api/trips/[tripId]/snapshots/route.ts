import { saveSnapshotRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";

/** The trip's saved versions, newest first (never their contents). */
export const GET = routeHandler(
  { ...memberTripRoute, rateLimit: "standard" },
  async ({ context, params }) =>
    noStoreJson({ data: await context.service.listSnapshots(context.viewer, uuidParam(params, "tripId")) }),
);

/** Saves the trip as it is now, with an optional name. */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "write", schema: saveSnapshotRequestSchema },
  async ({ context, data, params }) => {
    const result = await context.service.saveSnapshot(context.viewer, uuidParam(params, "tripId"), data);

    return noStoreJson({ data: result }, { status: HTTP_STATUS_CODES.CREATED });
  },
);

import { dateRangeConfirmRequestSchema } from "@/features/trips/schema/requests";
import { createNewDayTitle, memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Applies a previewed window change; 409 if the trip changed since the preview. */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "write", schema: dateRangeConfirmRequestSchema },
  async ({ context, data, params }) => noStoreJson({
    data: await context.service.confirmDateRange(
      context.viewer,
      uuidParam(params, "tripId"),
      data.window,
      data.expectedRevision,
      await createNewDayTitle(),
    ),
  }),
);

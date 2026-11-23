import { dateRangePreviewRequestSchema } from "@/features/trips/schema/requests";
import { createNewDayTitle, memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** What a new trip window would do to the days, at the current revision. Changes nothing. */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "standard", schema: dateRangePreviewRequestSchema },
  async ({ context, data, params }) => noStoreJson({
    data: await context.service.previewDateRange(
      context.viewer,
      uuidParam(params, "tripId"),
      data.window,
      await createNewDayTitle(),
    ),
  }),
);

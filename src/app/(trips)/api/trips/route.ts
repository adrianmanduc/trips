import { createTripRequestSchema } from "@/features/trips/schema/requests";
import { createNewDayTitle, memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";

/** The trips of the member's workspace. */
export const GET = routeHandler(
  { ...memberTripRoute, rateLimit: "standard" },
  async ({ context }) => noStoreJson({ data: await context.service.listTrips(context.viewer) }),
);

/** Creates a blank trip (with one empty day per date when dates are given). */
export const POST = routeHandler(
  { ...memberTripRoute, rateLimit: "write", schema: createTripRequestSchema },
  async ({ context, data }) => {
    const result = await context.service.createTrip(context.viewer, data, await createNewDayTitle());

    return noStoreJson({ data: result }, { status: HTTP_STATUS_CODES.CREATED });
  },
);

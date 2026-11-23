import { todoStatusChangeSchema } from "@/features/trips/schema/trip-changes";
import { memberTripRoute } from "@/features/trips/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/**
 * Marks a to-do done or open. Allowed by the `todo.setStatus` permission,
 * whichever layout (Plan or Travel) the request comes from.
 */
export const PUT = routeHandler(
  { ...memberTripRoute, rateLimit: "standard", schema: todoStatusChangeSchema },
  async ({ context, data, params }) => noStoreJson({
    data: await context.service.setTodoStatus(
      context.viewer,
      uuidParam(params, "tripId"),
      uuidParam(params, "todoId"),
      data.status,
    ),
  }),
);

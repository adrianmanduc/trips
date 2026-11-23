import { createAccountContext } from "@/features/account/server/context";
import { updateUserPreferencesSchema } from "@/features/account/types";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";

import type { UserPreferences } from "@/features/account/types";

/** The signed-in member's known preferences. */
export const GET = routeHandler(
  {
    createContext: createAccountContext,
    rateLimit: "standard",
  },
  async ({ context }) => {
    const data: UserPreferences = await context.preferences.list(context.userId);

    return noStoreJson({ data });
  },
);

/** Updates any subset of known preferences and returns the stored result. */
export const PATCH = routeHandler(
  {
    createContext: createAccountContext,
    rateLimit: "standard",
    schema: updateUserPreferencesSchema,
  },
  async ({ context, data: input }) => {
    await context.preferences.update(context.userId, input);
    const data: UserPreferences = await context.preferences.list(context.userId);

    return noStoreJson({ data });
  },
);

import { z } from "zod";

/** Bounded so hashing a submitted password can't be made expensive. */
export const SHARE_PASSWORD_LIMITS = { max: 200, min: 8 } as const;

export const shareAccessLevelSchema = z.enum(["full", "highlights"]);

/** A link's name, shown to planners only. */
export const SHARE_NAME_MAX = 100;

const name = z.string().trim().min(1)
  .max(SHARE_NAME_MAX);
const password = z.string().min(SHARE_PASSWORD_LIMITS.min).max(SHARE_PASSWORD_LIMITS.max);

/** A new link: it works at once, so it needs its password. */
export const createShareLinkRequestSchema = z.strictObject({
  accessLevel: shareAccessLevelSchema,
  name,
  password,
});

/** Renaming, a new level, or switching it on or off; at least one. */
export const updateShareLinkRequestSchema = z.strictObject({
  accessLevel: shareAccessLevelSchema.optional(),
  enabled: z.boolean().optional(),
  name: name.optional(),
}).refine((value) => Object.keys(value).length > 0, { message: "Nothing to change" });

export const rotateSharePasswordRequestSchema = z.strictObject({ password });

export type CreateShareLinkRequest = z.infer<typeof createShareLinkRequestSchema>;
export type UpdateShareLinkRequest = z.infer<typeof updateShareLinkRequestSchema>;

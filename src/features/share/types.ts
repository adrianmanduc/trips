import type { ShareAccessLevel } from "@/features/access/permissions";

/** A share link as its trip's planners see it in Settings. The password never leaves the server. */
export type ShareLink = {
  id: string,
  name: string,
  accessLevel: ShareAccessLevel,
  enabled: boolean,
  /** The last successful unlock, if any. */
  lastUsedAt: string | null,
  createdAt: string
};

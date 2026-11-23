import "server-only";

import { createMemberContext } from "@/features/auth/server/context";

import type { MemberViewer } from "../viewer";

/**
 * The signed-in workspace member as a Viewer: 401 without a session, 403 for
 * an account in no workspace. The single place every member route, page and
 * (later) MCP tool turns a session into a Viewer; share links get their own
 * resolver in WP10.
 */
export async function resolveMemberViewer(): Promise<MemberViewer> {
  const { role, userId, workspaceId } = await createMemberContext();

  return { kind: "member", role, userId, workspaceId };
}

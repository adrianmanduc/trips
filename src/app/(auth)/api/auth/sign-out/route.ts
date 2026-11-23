import { NextResponse } from "next/server";

import { routeHandler } from "@/lib/api/route-handler";
import { createClient } from "@/lib/supabase/server";

/** Same-origin only (via routeHandler), so another site cannot sign a member out. */
export const POST = routeHandler({}, async () => {
  const supabase = await createClient();
  await supabase.auth.signOut();

  return NextResponse.json({ success: true });
});

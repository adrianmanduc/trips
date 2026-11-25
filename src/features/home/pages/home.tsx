import { NoAccessPage } from "@/features/auth/pages/no-access";
import { getMemberAccess } from "@/features/auth/server/context";
import { TripListPage } from "@/features/trips/pages/trip-list";
import { createClient } from "@/lib/supabase/server";

import { SignedOutHomePage } from "./signed-out-home";

/** `/`: the trip list for workspace members, a no-access screen for other accounts, the bare brand page otherwise. */
export async function HomePage() {
  const access = await getMemberAccess(await createClient());

  if (access.status === "member") {
    return <TripListPage email={access.email} userId={access.userId} />;
  }

  if (access.status === "forbidden") {
    return <NoAccessPage email={access.email} />;
  }

  return <SignedOutHomePage />;
}

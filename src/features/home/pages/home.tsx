import { getAdminAccess } from "@/features/auth/api/context";
import { NoAccessPage } from "@/features/auth/pages/no-access";
import { TripListPage } from "@/features/trips/pages/trip-list";
import { createClient } from "@/lib/supabase/server";

import { SignedOutHomePage } from "./signed-out-home";

/** `/`: the trip list for admins, a no-access screen for other accounts, the bare brand page otherwise. */
export async function HomePage() {
  const access = await getAdminAccess(await createClient());

  if (access.status === "admin") {
    return <TripListPage />;
  }

  if (access.status === "forbidden") {
    return <NoAccessPage email={access.email} />;
  }

  return <SignedOutHomePage />;
}

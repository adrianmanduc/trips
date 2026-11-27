import { redirect } from "next/navigation";

import { routes } from "@/utils/routes";

/** Members find Resources on the trip's Settings; older links land there. */
export default async function Page({ params }: PageProps<"/trips/[tripId]/plan/resources">) {
  redirect(routes.tripPage((await params).tripId, "plan", "settings"));
}

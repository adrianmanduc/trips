import { MemberShell } from "@/components/layout/member-shell";

import { ModeSwitch } from "../components/shell/mode-switch";
import { PlanModeStrip } from "../components/shell/plan-mode-strip";
import { TripBottomBar } from "../components/shell/trip-bottom-bar";

import type { TripLayout } from "../components/shell/use-trip-page";
import type { ReactNode } from "react";

type TripChromeProps = {
  tripId: string,
  layout: TripLayout,
  /** The header's account area: a member's account menu, a share-link viewer's Lock. */
  accountActions: ReactNode,
  /** Where the logo leads (home for members, the shared trip for its viewers). */
  logoHref?: string,
  children: ReactNode
};

/**
 * The frame around a trip's pages, the same for members and share-link
 * viewers: the site header with the Plan/Travel switch, the Plan mode strip,
 * and the phone's bottom bar. In Travel below `lg` the header is quiet (not
 * sticky, no switch). The caller decides who may see the trip.
 */
export function TripChrome({
  accountActions, children, layout, logoHref, tripId,
}: TripChromeProps) {
  return (
    <MemberShell
      accountActions={accountActions}
      actions={<ModeSwitch layout={layout} tripId={tripId} />}
      banner={layout === "plan" ? <PlanModeStrip tripId={tripId} /> : undefined}
      logoHref={logoHref}
      mobileActions={<TripBottomBar layout={layout} tripId={tripId} />}
      // Travel on a phone: the header scrolls away and the Plan/Travel switch lives in More.
      quietOnMobile={layout === "travel"}
    >
      {children}
    </MemberShell>
  );
}

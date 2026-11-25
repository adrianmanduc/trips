import { ThemeMenu } from "@/components/common/theme-menu";
import { Logo } from "@/components/ui/logo";
import { routes } from "@/utils/routes";

import { SiteFooter } from "./site-footer";

import type { Route } from "next";
import type { ReactNode } from "react";

type MemberShellProps = {
  children: ReactNode,
  /** Page controls between the logo and the account area, e.g. the Plan/Travel switch. */
  actions?: ReactNode,
  /**
   * Account controls at the end of the header, e.g. `<AccountMenu email={…} />`.
   * Passed in so this layout never imports a feature.
   */
  accountActions?: ReactNode,
  /**
   * A `MobileActionBar` with the page's main actions on phones (it may render
   * nothing). Pages show the same actions inline from `sm`. A bar shown up to
   * `lg` instead (the trip's navigation) marks itself `data-mobile-action-bar="until-lg"`.
   */
  mobileActions?: ReactNode,
  /** A full-width strip above the header, e.g. "Plan mode" on a trip. It scrolls away; the header then sticks. */
  banner?: ReactNode,
  /** Where the logo leads: home for members; a share-link viewer's own trip. */
  logoHref?: string
};

/**
 * Frame for every signed-in member page: a sticky header with the logo (home),
 * page actions, the theme switch and account controls. Callers must already
 * have checked access; the shell renders no data of its own.
 */
export function MemberShell({
  accountActions, actions, banner, children, logoHref = routes.home, mobileActions,
}: MemberShellProps) {
  return (
    // Room for a bottom bar when one is shown, so it never covers the footer.
    <div
      className={`
        flex min-h-svh flex-col bg-background max-lg:has-data-[mobile-action-bar=until-lg]:pb-24
        max-sm:has-data-mobile-action-bar:pb-24
      `}
    >
      {banner}
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md supports-backdrop-filter:bg-background/80">
        <div className="container mx-auto flex h-16 items-center gap-3 px-4 sm:px-5">
          <Logo className="sm:hidden" href={logoHref as Route} size="sm" variant="icon" />
          <Logo className="hidden sm:inline-flex" href={logoHref as Route} size="sm" />
          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
            {actions}
            <ThemeMenu />
            {accountActions}
          </div>
        </div>
      </header>
      <main className="container mx-auto w-full flex-1 px-4 py-8 sm:px-5 sm:py-12">
        {children}
      </main>
      <SiteFooter />
      {mobileActions}
    </div>
  );
}

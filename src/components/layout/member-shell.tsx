import { ThemeMenu } from "@/components/common/theme-menu";
import { Logo } from "@/components/ui/logo";
import { routes } from "@/utils/routes";

import { SiteFooter } from "./site-footer";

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
   * nothing). Pages show the same actions inline from `sm`.
   */
  mobileActions?: ReactNode
};

/**
 * Frame for every signed-in member page: a sticky header with the logo (home),
 * page actions, the theme switch and account controls. Callers must already
 * have checked access; the shell renders no data of its own.
 */
export function MemberShell({
  accountActions, actions, children, mobileActions,
}: MemberShellProps) {
  return (
    // Room for a bottom bar when one is shown, so it never covers the footer.
    <div className="flex min-h-svh flex-col bg-background max-sm:has-data-mobile-action-bar:pb-20">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur supports-backdrop-filter:bg-background/70">
        <div className="container mx-auto flex h-16 items-center gap-3 px-4 sm:px-5">
          <Logo className="sm:hidden" href={routes.home} size="sm" variant="icon" />
          <Logo className="hidden sm:inline-flex" href={routes.home} size="sm" />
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

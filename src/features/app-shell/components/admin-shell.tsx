import { ThemeToggle } from "@/components/common/theme-toggle";
import { Logo } from "@/components/ui/logo";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { routes } from "@/utils/routes";

import type { ReactNode } from "react";

type AdminShellProps = {
  children: ReactNode,
  /** Extra controls between the logo and the account actions, e.g. Plan/Travel mode. */
  actions?: ReactNode
};

/**
 * Frame for every signed-in admin page: sticky header with the logo (home),
 * page actions, the theme switch and sign out. Callers must already have
 * checked admin access; the shell renders no data of its own.
 */
export function AdminShell({ actions, children }: AdminShellProps) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur supports-backdrop-filter:bg-background/70">
        <div className="container mx-auto flex h-16 items-center gap-3 px-4 sm:px-5">
          <Logo className="sm:hidden" href={routes.home} size="sm" variant="icon" />
          <Logo className="hidden sm:inline-flex" href={routes.home} size="sm" />
          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
            {actions}
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="container mx-auto w-full flex-1 px-4 py-8 sm:px-5 sm:py-12">
        {children}
      </main>
    </div>
  );
}

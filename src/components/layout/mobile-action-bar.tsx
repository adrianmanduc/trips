import type { ReactNode } from "react";

/**
 * A page's main actions in a bar fixed to the bottom of the screen on phones
 * (thumb reach); hidden from `sm`. Pass it to `MemberShell`'s `mobileActions`,
 * which then keeps room for it so it never covers the footer.
 */
export function MobileActionBar({ children }: { children: ReactNode }) {
  return (
    <div
      className={`
        fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-border/80 bg-background/95 px-4 pt-3
        pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden
      `}
      data-mobile-action-bar=""
    >
      {children}
    </div>
  );
}

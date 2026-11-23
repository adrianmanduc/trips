"use client";

import { LogOutIcon, UserRoundIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useSignOut } from "@/features/auth/api/mutations";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";

/**
 * The account control in the member header: a person icon that opens a menu
 * with the signed-in email and Sign out. Keeps the header quiet on phones.
 */
export function AccountMenu({ email }: { email: string }) {
  const t = useText("auth");
  const signOut = useSignOut();
  const showRequestErrorToast = useRequestErrorToast();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button iconOnly aria-label={t("account.menu")} variant="ghost" />}>
        <UserRoundIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto max-w-[min(20rem,calc(100vw-2rem))] min-w-56">
        <div className="px-2.5 pt-1.5 pb-2">
          <p className="text-xs text-muted-foreground">{t("account.signedInAs")}</p>
          <p className="mt-0.5 text-sm font-medium wrap-anywhere">{email}</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={signOut.isPending}
          onClick={() => signOut.mutate(undefined, {
            onError: (error) => showRequestErrorToast(error, { title: t("errors.title") }),
          })}
        >
          <LogOutIcon aria-hidden="true" />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

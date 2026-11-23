"use client";

import { Button } from "@/components/ui/button";
import { useSignOut } from "@/features/auth/api/mutations";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";

export function SignOutButton() {
  const t = useText("auth");
  const signOut = useSignOut();
  const showRequestErrorToast = useRequestErrorToast();

  return (
    <Button
      color="secondary"
      loading={signOut.isPending}
      variant="flat"
      onClick={() => signOut.mutate(undefined, {
        onError: (error) => showRequestErrorToast(error, { title: t("errors.title") }),
      })}
    >
      {t("signOut")}
    </Button>
  );
}

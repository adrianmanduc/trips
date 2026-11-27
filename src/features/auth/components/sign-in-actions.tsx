"use client";

import { AlertCircle, ShieldX } from "lucide-react";
import { useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useSignInWithGoogle } from "@/features/auth/api/mutations";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";

import { GoogleSignInButton } from "./google-sign-in-button";

/**
 * Why the last sign-in ended back here, as `/api/auth/callback` reports it in
 * `?error=`: `no_access` when the Google account isn't one of the trip's
 * people (it was signed straight back out), `auth_callback` when Google
 * sign-in was cancelled or failed.
 */
export type SignInError = "auth_callback" | "no_access";

export function signInErrorOf(value: string | null): SignInError | null {
  return value === "auth_callback" || value === "no_access" ? value : null;
}

/** The notice for a sign-in that didn't let the person in. */
export function SignInAlert({ className, error }: { error: SignInError, className?: string }) {
  const t = useText("auth");
  const Icon = error === "no_access" ? ShieldX : AlertCircle;
  const copy = error === "no_access" ? "notAuthorized" : "callbackFailed";

  return (
    <Alert className={className} role="alert" variant={error === "no_access" ? "destructive" : "warning"}>
      <Icon aria-hidden="true" />
      <AlertTitle>{t(`${copy}.title`)}</AlertTitle>
      <AlertDescription>{t(`${copy}.description`)}</AlertDescription>
    </Alert>
  );
}

/** "Continue with Google", returning to `redirectTo` once the account is let in. */
export function GoogleSignIn({ className, redirectTo }: { redirectTo: string, className?: string }) {
  const t = useText("auth");
  const [isRedirecting, setIsRedirecting] = useState(false);
  const showRequestErrorToast = useRequestErrorToast();
  const { isPending, mutate: signInWithGoogle } = useSignInWithGoogle();

  const start = () => {
    setIsRedirecting(true);
    signInWithGoogle(
      { redirectTo },
      {
        onError: (error) => {
          showRequestErrorToast(error, { title: t("errors.title") });
          setIsRedirecting(false);
        },
      },
    );
  };

  return (
    <GoogleSignInButton
      className={className}
      disabled={isPending || isRedirecting}
      label={t("signIn.google")}
      loading={isPending || isRedirecting}
      onClick={start}
    />
  );
}

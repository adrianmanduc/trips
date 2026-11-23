"use client";
import { AlertCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Logo } from "@/components/ui/logo";
import { useSignInWithGoogle } from "@/features/auth/api/mutations";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { GoogleSignInButton } from "./google-sign-in-button";

/** Google is the only sign-in method; accounts are provisioned out of band. */
export function AuthForm() {
  const searchParams = useSearchParams();
  const t = useText("auth");
  const [isRedirecting, setIsRedirecting] = useState(false);

  const redirectTo = searchParams.get("redirectTo") || routes.home;
  // Set by /api/auth/callback when the code exchange fails or is cancelled.
  const hasCallbackFailed = searchParams.get("error") === "auth_callback";
  const showRequestErrorToast = useRequestErrorToast();
  const { isPending, mutate: signInWithGoogle } = useSignInWithGoogle();

  const handleGoogleSignIn = () => {
    setIsRedirecting(true);
    signInWithGoogle(
      { redirectTo },
      {
        onError: (error) => {
          showRequestErrorToast(error, { title: t("errors.title") });
          setIsRedirecting(false);
        },
      }
    );
  };

  return (
    <div className="w-full max-w-lg bg-card p-0 md:rounded-2xl md:border md:border-border/80 md:p-12 md:shadow-sm">
      <div className="flex flex-col items-center">
        <Logo className="mb-6" variant="logo" />
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-semibold tracking-tight">
            {t("signIn.title")}
          </h1>
          <p className="text-base leading-6 text-muted-foreground">
            {t("signIn.description")}
          </p>
        </div>
      </div>
      {hasCallbackFailed && (
        <Alert className="mt-6" variant="warning">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>{t("callbackFailed.title")}</AlertTitle>
          <AlertDescription>{t("callbackFailed.description")}</AlertDescription>
        </Alert>
      )}
      <div className="mt-8">
        <GoogleSignInButton
          disabled={isPending || isRedirecting}
          label={t("signIn.google")}
          loading={isPending || isRedirecting}
          onClick={handleGoogleSignIn}
        />
      </div>
    </div>
  );
}

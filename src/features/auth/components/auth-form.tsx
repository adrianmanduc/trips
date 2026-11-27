"use client";
import { useSearchParams } from "next/navigation";

import { Logo } from "@/components/ui/logo";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { GoogleSignIn, SignInAlert, signInErrorOf } from "./sign-in-actions";

/**
 * `/sign-in`, where a signed-out visit to a member page is sent: Google is
 * the only sign-in method; accounts are provisioned out of band.
 */
export function AuthForm() {
  const searchParams = useSearchParams();
  const t = useText("auth");
  const redirectTo = searchParams.get("redirectTo") || routes.home;
  const error = signInErrorOf(searchParams.get("error"));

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
      {error && <SignInAlert className="mt-6" error={error} />}
      <div className="mt-8">
        <GoogleSignIn redirectTo={redirectTo} />
      </div>
    </div>
  );
}

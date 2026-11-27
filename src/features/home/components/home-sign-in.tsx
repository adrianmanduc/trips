"use client";

import { useSearchParams } from "next/navigation";

import { GoogleSignIn, SignInAlert, signInErrorOf } from "@/features/auth/components/sign-in-actions";
import { routes } from "@/utils/routes";

/**
 * The home page's way in: "Continue with Google", and above it why the last
 * attempt came back here (an account that isn't one of the trip's people, or
 * a sign-in that didn't complete).
 */
export function HomeSignIn({ className }: { className?: string }) {
  const error = signInErrorOf(useSearchParams().get("error"));

  return (
    <div className={className}>
      {error && <SignInAlert className="mb-5 text-start" error={error} />}
      <GoogleSignIn redirectTo={routes.home} />
    </div>
  );
}

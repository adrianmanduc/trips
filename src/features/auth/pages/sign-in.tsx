import { Suspense } from "react";

import { Spinner } from "@/components/ui/spinner";

import { AuthForm } from "../components/auth-form";

/** `/sign-in`: Google only, linked from nowhere in the UI. */
export function SignInPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <AuthForm />
    </Suspense>
  );
}

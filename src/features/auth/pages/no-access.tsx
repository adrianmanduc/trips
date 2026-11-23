import { Logo } from "@/components/ui/logo";
import { getText } from "@/i18n/get-text";

import { AuthShell } from "../components/auth-shell";
import { SignOutButton } from "../components/sign-out-button";

/** Shown to a signed-in account that belongs to no workspace. Reveals no app data. */
export async function NoAccessPage({ email }: { email: string }) {
  const t = await getText("auth.noAccess");

  return (
    <AuthShell>
      <div className="w-full max-w-lg bg-card p-0 text-center md:rounded-2xl md:border md:border-border/80 md:p-12 md:shadow-sm">
        <div className="flex flex-col items-center">
          <Logo className="mb-6" variant="logo" />
          <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-2 text-base leading-6 text-muted-foreground">{t("description")}</p>
          {email && (
            <p className="mt-4 min-w-0 text-sm wrap-anywhere text-muted-foreground">
              {t("signedInAs", { email })}
            </p>
          )}
        </div>
        <div className="mt-8 flex justify-center">
          <SignOutButton />
        </div>
      </div>
    </AuthShell>
  );
}

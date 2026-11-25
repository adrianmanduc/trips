import "server-only";

import { AlertCircle, LockKeyholeIcon } from "lucide-react";
import { redirect } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/ui/logo";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { getText } from "@/i18n/get-text";
import { createAdminClient } from "@/lib/supabase/admin";
import { routes } from "@/utils/routes";

import { createShareAccessRepository, isLinkId, resolveLinkViewer } from "../server/link-access";
import { isLinkOpen } from "../server/link-session";

import type { UnlockFailure } from "../server/unlock";
import type { Metadata } from "next";

/** Generic on purpose: nothing about the trip, the link or whether it exists. */
export async function shareMetadata(): Promise<Metadata> {
  const t = await getText("trips.viewer");

  return {
    description: t("metaDescription"),
    openGraph: { description: t("metaDescription"), title: t("metaTitle") },
    robots: { follow: false, index: false },
    title: t("metaTitle"),
  };
}

async function GateCard({ error, linkId }: { linkId: string, error: UnlockFailure | null }) {
  const t = await getText("trips.viewer.gate");

  return (
    <div className="w-full max-w-md bg-card p-0 md:rounded-2xl md:border md:border-border/80 md:p-10 md:shadow-sm">
      <div className="flex flex-col items-center text-center">
        <Logo className="mb-6" variant="logo" />
        <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
          <LockKeyholeIcon aria-hidden="true" className="size-5" />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-2 text-base leading-6 text-muted-foreground">{t("description")}</p>
      </div>
      {error && (
        <Alert className="mt-6" role="alert" variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{t(`errors.${error}`)}</AlertDescription>
        </Alert>
      )}
      {/* A plain form post: the gate works without JavaScript, and the password never lands in a URL. */}
      <form action={routes.shareUnlock(linkId)} className="mt-8 flex flex-col gap-4" method="post">
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium" htmlFor="share-password">{t("password")}</label>
          <Input
            autoFocus
            required
            aria-invalid={error === "password" || undefined}
            autoCapitalize="off"
            autoComplete="current-password"
            autoCorrect="off"
            className="text-base"
            id="share-password"
            maxLength={200}
            name="password"
            spellCheck={false}
            type="password"
          />
        </div>
        <Button fullWidth size="lg" type="submit">{t("submit")}</Button>
      </form>
    </div>
  );
}

async function Unavailable() {
  const t = await getText("trips.viewer.unavailable");

  return (
    <div className="w-full max-w-md bg-card p-0 text-center md:rounded-2xl md:border md:border-border/80 md:p-10 md:shadow-sm">
      <Logo className="mb-6 inline-flex" variant="logo" />
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-2 text-base leading-6 text-muted-foreground">{t("description")}</p>
    </div>
  );
}

const asFailure = (value: string | string[] | undefined): UnlockFailure | null =>
  (value === "password" || value === "throttled" ? value : null);

/**
 * `/share/<linkId>`: a viewer with a valid session goes straight to the trip;
 * an open link asks for its password; anything else (unknown, off, expired,
 * deleted, malformed) gets one identical "unavailable" page.
 */
export async function ShareGatePage({ params, searchParams }: PageProps<"/share/[linkId]">) {
  const { linkId } = await params;

  if (isLinkId(linkId)) {
    if (await resolveLinkViewer(linkId)) {
      redirect(routes.shareTravel(linkId));
    }

    if (isLinkOpen(await createShareAccessRepository(createAdminClient()).lookup(linkId))) {
      return <AuthShell><GateCard error={asFailure((await searchParams).error)} linkId={linkId} /></AuthShell>;
    }
  }

  return <AuthShell><Unavailable /></AuthShell>;
}

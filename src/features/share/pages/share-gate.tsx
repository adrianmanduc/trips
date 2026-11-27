import "server-only";

import { AlertCircle, LockKeyholeIcon } from "lucide-react";
import { redirect } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/ui/logo";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { getText } from "@/i18n/get-text";
import { routes } from "@/utils/routes";

import { GateSplash } from "../components/gate-splash";
import { UnlockButton } from "../components/unlock-button";
import { SHARE_PASSWORD_LIMITS } from "../schema/requests";
import { canonicalLinkId, lookupLink, resolveLinkViewer } from "../server/link-access";
import { isLinkOpen } from "../server/link-session";

import { viewerTodayPath } from "./share-trip-layout";

import type { UnlockFailure } from "../server/unlock";
import type { Metadata } from "next";
import type { ReactNode } from "react";

/**
 * The share link's own preview image (public/share-preview.png): the logo
 * centred, so the square crop chat apps show on desktop still holds it. It has
 * to be named here: an `openGraph` block replaces the one the root layout
 * inherits, image included, and without one WhatsApp falls back to the 16px
 * favicon.
 */
const SHARE_PREVIEW_IMAGE = { height: 630, url: "/share-preview.png", width: 1200 } as const;

/** Generic on purpose: nothing about the trip, the link or whether it exists. */
export async function shareMetadata(): Promise<Metadata> {
  const t = await getText("trips.viewer");

  return {
    description: t("metaDescription"),
    openGraph: {
      description: t("metaDescription"),
      images: [{ ...SHARE_PREVIEW_IMAGE, alt: t("previewAlt") }],
      title: t("metaTitle"),
      type: "website",
    },
    robots: { follow: false, index: false },
    title: t("metaTitle"),
    twitter: { card: "summary_large_image", images: [SHARE_PREVIEW_IMAGE.url] },
  };
}

const PASSWORD_FIELD_ID = "share-password";

/** The gate's card: logo, an optional icon, a heading and a line of text, then the rest. */
function GateFrame({
  children, description, icon, title,
}: { title: string, description: string, icon?: ReactNode, children?: ReactNode }) {
  return (
    <AuthShell>
      <div className="w-full max-w-md bg-card p-0 md:rounded-2xl md:border md:border-border/80 md:p-10 md:shadow-sm">
        <div className="flex flex-col items-center text-center">
          <Logo className="mb-6" variant="logo" />
          {icon}
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-base leading-6 text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
    </AuthShell>
  );
}

async function PasswordGate({ error, linkId }: { linkId: string, error: UnlockFailure | null }) {
  const t = await getText("trips.viewer.gate");

  return (
    <>
      {/* The logo's splash plays whenever the gate opens without an error; after a wrong password the form shows at once. */}
      {!error && <GateSplash />}
      <GateFrame
        description={t("description")}
        icon={(
          <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
            <LockKeyholeIcon aria-hidden="true" className="size-5" />
          </span>
        )}
        title={t("title")}
      >
        {error && (
          <Alert className="mt-6" role="alert" variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>{t(`errors.${error}`)}</AlertDescription>
          </Alert>
        )}
        {/* A plain form post: the gate works without JavaScript, and the password never lands in a URL. */}
        <form action={routes.shareUnlock(linkId)} className="mt-8 flex flex-col gap-4" method="post">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium" htmlFor={PASSWORD_FIELD_ID}>{t("password")}</label>
            <Input
              autoFocus
              required
              aria-invalid={error === "password" || undefined}
              autoCapitalize="off"
              autoComplete="current-password"
              autoCorrect="off"
              className="text-base"
              id={PASSWORD_FIELD_ID}
              maxLength={SHARE_PASSWORD_LIMITS.max}
              name="password"
              spellCheck={false}
              type="password"
            />
          </div>
          <UnlockButton label={t("submit")} />
        </form>
      </GateFrame>
    </>
  );
}

async function Unavailable() {
  const t = await getText("trips.viewer.unavailable");

  return <GateFrame description={t("description")} title={t("title")} />;
}

const asFailure = (value: string | string[] | undefined): UnlockFailure | null =>
  (value === "password" || value === "throttled" ? value : null);

/**
 * `/share/<linkId>`: a viewer with a valid session goes straight to the trip;
 * an open link asks for its password; anything else (unknown, off, expired,
 * deleted, malformed) gets one identical "unavailable" page. Another spelling
 * of a link id (upper case) is sent to its one canonical address.
 */
export async function ShareGatePage({ params, searchParams }: PageProps<"/share/[linkId]">) {
  const { linkId: rawLinkId } = await params;
  const linkId = canonicalLinkId(rawLinkId);

  if (!linkId) {
    return <Unavailable />;
  }

  const error = asFailure((await searchParams).error);

  if (linkId !== rawLinkId) {
    redirect(`${routes.shareGate(linkId)}${error ? `?error=${error}` : ""}`);
  }

  const viewer = await resolveLinkViewer(linkId);

  if (viewer) {
    // Straight to today's day (or the Summary), not through the "today" address.
    redirect(await viewerTodayPath(viewer));
  }

  return isLinkOpen(await lookupLink(linkId)) ? <PasswordGate error={error} linkId={linkId} /> : <Unavailable />;
}

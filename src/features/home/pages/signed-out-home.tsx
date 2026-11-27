import { Suspense } from "react";

import { OFFLINE_CLEAR, OfflineMarker } from "@/components/common/offline-marker";
import { ThemeMenu } from "@/components/common/theme-menu";
import { SiteFooter } from "@/components/layout/site-footer";
import { Button } from "@/components/ui/button";
import { RouteReveal } from "@/components/ui/route-reveal";
import { getText } from "@/i18n/get-text";
import { brand } from "@/utils/brand";
import { routes } from "@/utils/routes";

import { HomeSignIn } from "../components/home-sign-in";

const FIELD_MASK = "radial-gradient(ellipse 70% 60% at 50% 45%, black 20%, transparent 75%)";

/**
 * The public face of the site: the brand and "Continue with Google". An
 * account that isn't one of the trip's people is signed straight back out by
 * the sign-in callback and lands here with `?error=no_access`, which shows
 * above the button. Nothing here is indexed (see `robots.ts` and the
 * site-wide `X-Robots-Tag`).
 */
export async function SignedOutHomePage() {
  const t = await getText("common.home");

  return (
    <main className="relative isolate flex min-h-svh flex-col items-center justify-center overflow-hidden px-5 py-24 text-center">
      {/* Dot-matrix field and a soft brand glow behind the mark. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_42%,var(--brand-subtle)_0%,transparent_70%)]" />
        <div
          className="absolute inset-0 opacity-7"
          style={{
            backgroundImage: "radial-gradient(circle, var(--foreground) 1.2px, transparent 1.7px)",
            backgroundPosition: "center",
            backgroundSize: "22px 22px",
            maskImage: FIELD_MASK,
            WebkitMaskImage: FIELD_MASK,
          }}
        />
      </div>

      {/* Nobody is signed in: offline copies of trip pages go. */}
      <OfflineMarker value={OFFLINE_CLEAR} />
      <ThemeMenu className="absolute top-4 right-4" />

      <h1 className="sr-only">{brand.name}</h1>

      <p className="text-xs font-semibold tracking-[0.22em] text-brand uppercase motion-safe:animate-fade-in">
        {t("eyebrow")}
      </p>

      <RouteReveal className="mt-10 max-w-80 sm:max-w-lg" />

      <p
        className="mt-12 max-w-md text-lg leading-relaxed text-balance text-muted-foreground motion-safe:animate-fade-in sm:text-xl"
        style={{ animationDelay: "1900ms" }}
      >
        {t("tagline")}
      </p>

      <div className="mt-10 w-full max-w-xs motion-safe:animate-fade-in" style={{ animationDelay: "2100ms" }}>
        {/* Reads `?error=` in the browser, so the page itself can stay static. */}
        <Suspense>
          <HomeSignIn />
        </Suspense>
      </div>

      {process.env.NODE_ENV === "development" && (
        <Button className="mt-10" color="brand" href={routes.devThemePlayground} variant="outline">
          {t("designSystem")}
        </Button>
      )}

      <div
        className="absolute inset-x-0 bottom-2 flex flex-col items-center motion-safe:animate-fade-in"
        style={{ animationDelay: "2300ms" }}
      >
        <p className="text-xs tracking-[0.18em] text-muted-foreground/70 uppercase">{t("signature")}</p>
        <SiteFooter className="pt-3 pb-4" variant="credit" />
      </div>
    </main>
  );
}

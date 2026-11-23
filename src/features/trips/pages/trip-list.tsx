import { Logo } from "@/components/ui/logo";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { getText } from "@/i18n/get-text";
import { routes } from "@/utils/routes";

/** Admin home. Placeholder until the trip list, create and import land (WP6). */
export async function TripListPage() {
  const t = await getText("trips.list");

  return (
    <div className="min-h-svh bg-background">
      <header className="border-b border-border/80">
        <div className="container mx-auto flex h-16 items-center justify-between px-5">
          <Logo href={routes.home} size="sm" />
          <SignOutButton />
        </div>
      </header>
      <main className="container mx-auto px-5 py-12">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-2 text-muted-foreground">{t("empty")}</p>
      </main>
    </div>
  );
}

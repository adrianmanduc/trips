import { AdminShell } from "@/components/layout/admin-shell";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { getText } from "@/i18n/get-text";

/** Member home. Placeholder until the trip list, create and import land (WP6). */
export async function TripListPage() {
  const t = await getText("trips.list");

  return (
    <AdminShell accountActions={<SignOutButton />}>
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("empty")}</p>
    </AdminShell>
  );
}

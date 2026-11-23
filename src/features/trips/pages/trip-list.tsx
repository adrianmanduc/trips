import { AdminShell } from "@/features/app-shell/components/admin-shell";
import { getText } from "@/i18n/get-text";

/** Admin home. Placeholder until the trip list, create and import land (WP6). */
export async function TripListPage() {
  const t = await getText("trips.list");

  return (
    <AdminShell>
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("empty")}</p>
    </AdminShell>
  );
}

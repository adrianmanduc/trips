import { ErrorScreen } from "@/components/common/error-screen";
import { getText } from "@/i18n/get-text";

import type { Metadata } from "next";

export const dynamic = "force-static";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/**
 * What the offline service worker shows for a page that wasn't saved on this
 * device. Static and public: it holds no trip data. The worker keeps a copy
 * when it installs.
 */
export default async function OfflinePage() {
  const t = await getText("offline.page");

  return <ErrorScreen description={t("description")} homeLabel={t("home")} title={t("title")} />;
}

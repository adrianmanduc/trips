import { getText } from "@/i18n/get-text";
import { brand } from "@/utils/brand";

import type { MetadataRoute } from "next";

/** The web app manifest, built from the brand and the shared description. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = await getText("common");

  return {
    background_color: brand.themeColor,
    description: t("description"),
    display: "standalone",
    icons: [
      { sizes: "192x192", src: "/icon-192.png", type: "image/png" },
      { sizes: "512x512", src: "/icon-512.png", type: "image/png" },
    ],
    name: brand.siteName,
    short_name: brand.shortName,
    start_url: "/",
    theme_color: brand.themeColor,
  };
}

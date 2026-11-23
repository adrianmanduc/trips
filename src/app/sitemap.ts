import { appConfig } from "@/config";

import type { MetadataRoute } from "next";

// Only the public brand page belongs here. Sign-in, admin and share pages are
// never listed.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      changeFrequency: "monthly",
      priority: 1,
      url: `${appConfig.site.url}/`,
    },
  ];
}

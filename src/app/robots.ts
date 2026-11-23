import { appConfig } from "@/config";

import type { MetadataRoute } from "next";

// The sign-in path is deliberately not listed: naming it here would advertise
// it. Share pages are not disallowed either, so crawlers can fetch the gate
// and see its noindex directive.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      allow: "/",
      disallow: [
        "/api/",
        "/dev/",
        "/trips/",
      ],
      userAgent: "*",
    },
    sitemap: `${appConfig.site.url}/sitemap.xml`,
  };
}

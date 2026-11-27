import type { MetadataRoute } from "next";

/**
 * Nothing on this site is for crawlers: it is a private planner for two
 * people, and family open trips through links they are given. Every bot (search
 * engines and AI crawlers alike) is asked to fetch nothing, and there is no
 * sitemap. Bots that ignore robots.txt still meet the site-wide
 * `X-Robots-Tag: noindex` header and the pages' noindex metadata.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ disallow: "/", userAgent: "*" }],
  };
}

import { appConfig } from "@/config";

import type { MetadataRoute } from "next";

/**
 * AI training and answer-engine crawlers: nothing here is for them, and each
 * fetch costs a function run. Crawlers that ignore robots.txt are left to the
 * host's bot protection.
 */
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "anthropic-ai",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "PerplexityBot",
  "Perplexity-User",
  "Bytespider",
  "Amazonbot",
  "meta-externalagent",
  "Diffbot",
  "cohere-ai",
] as const;

// The sign-in path is deliberately not listed: naming it here would advertise
// it. Share pages are not disallowed for search engines, so they can fetch the
// gate and see its noindex directive.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { disallow: "/", userAgent: [...AI_CRAWLERS] },
      {
        allow: "/",
        disallow: [
          "/api/",
          "/dev/",
          "/trips/",
        ],
        userAgent: "*",
      },
    ],
    sitemap: `${appConfig.site.url}/sitemap.xml`,
  };
}

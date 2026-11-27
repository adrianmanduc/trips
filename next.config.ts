import createNextIntlPlugin from "next-intl/plugin";

import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin({
  requestConfig: "./src/i18n/request.ts",
  experimental: {
    // Generates typed declarations for each messages file. Register new
    // namespaces here and in src/i18n/messages.ts.
    createMessagesDeclaration: [
      "./messages/en/auth.json",
      "./messages/en/common.json",
      "./messages/en/countries.json",
      "./messages/en/offline.json",
      "./messages/en/theme-playground.json",
      "./messages/en/trips.json",
    ],
  },
});

/**
 * One id per build, so the offline service worker is re-registered (and drops
 * older build files) after each deploy: Vercel's commit, else the build time.
 */
const buildId = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? Date.now().toString(36);

const nextConfig: NextConfig = {
  // `pnpm dev:local` builds into .next-local so it can run beside `pnpm dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  reactCompiler: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  headers: async () => [
    {
      // Every page and API response: never indexed, followed or archived by a search engine or
      // AI crawler (robots.txt asks them to fetch nothing; this covers bots that ignore it), never
      // framed by another site (clickjacking on Settings or the share gate), no MIME sniffing, only
      // the origin sent to other sites, HTTPS only, and no camera, microphone, location or payment access.
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
      ],
      source: "/:path*",
    },
    {
      // Shared trips and their gate are never cached (handlers set the same header).
      headers: [
        { key: "Cache-Control", value: "private, no-store" },
      ],
      source: "/share/:path*",
    },
    {
      // The offline service worker: always checked for a new version, never served stale.
      headers: [
        { key: "Cache-Control", value: "no-cache" },
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
      ],
      source: "/sw.js",
    },
  ],
};

export default withNextIntl(nextConfig);

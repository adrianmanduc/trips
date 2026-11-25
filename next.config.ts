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
      "./messages/en/theme-playground.json",
      "./messages/en/trips.json",
    ],
  },
});

const nextConfig: NextConfig = {
  // `pnpm dev:local` builds into .next-local so it can run beside `pnpm dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactCompiler: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // Shared trips and their gate are never indexed or cached (handlers set the same headers).
  headers: async () => [
    {
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "Cache-Control", value: "private, no-store" },
      ],
      source: "/share/:path*",
    },
  ],
};

export default withNextIntl(nextConfig);

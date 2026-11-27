import { font } from "@/components/common/fonts";
import { Providers } from "@/components/common/providers";
import { appConfig } from "@/config";
import { getText } from "@/i18n/get-text";
import { brand } from "@/utils/brand";

import "@/styles/index.css";

import type { Metadata, Viewport } from "next";

export const viewport: Viewport = {
  themeColor: brand.themeColor,
};

// Icons and the social image come from the file conventions in this folder:
// favicon.ico, icon.svg, apple-icon.png and opengraph-image.png.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getText("common");

  return {
    applicationName: brand.name,
    description: t("description"),
    metadataBase: new URL(appConfig.site.url),
    // A private site: no page is for search engines (see robots.ts and the X-Robots-Tag header).
    robots: {
      follow: false,
      googleBot: { follow: false, index: false, noimageindex: true },
      index: false,
      nocache: true,
    },
    openGraph: {
      description: t("description"),
      siteName: brand.siteName,
      title: brand.name,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
    },
    title: {
      default: brand.name,
      template: `%s | ${brand.name}`,
    },
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // next-themes sets the `dark` class before hydration.
    <html suppressHydrationWarning className={`${font.variable} font-sans`} lang="en">
      <body>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}

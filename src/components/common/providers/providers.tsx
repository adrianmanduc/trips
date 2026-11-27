import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

import { formats } from "@/i18n/formats";

import { ClientProviders } from "./client-providers";

/** Copy the browser never needs in production: the theme playground is a development page. */
const DEVELOPMENT_ONLY_MESSAGES = ["theme-playground"];

export async function Providers({ children }: { children: React.ReactNode }) {
  const all = await getMessages();
  const messages = process.env.NODE_ENV === "production"
    ? Object.fromEntries(Object.entries(all).filter(([namespace]) => !DEVELOPMENT_ONLY_MESSAGES.includes(namespace)))
    : all;
  return (
    <NextIntlClientProvider formats={formats} messages={messages}>
      <ClientProviders>{children}</ClientProviders>
    </NextIntlClientProvider>
  );
}

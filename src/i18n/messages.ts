import auth from "../../messages/en/auth.json";
import common from "../../messages/en/common.json";
import countries from "../../messages/en/countries.json";
import offline from "../../messages/en/offline.json";
import themePlayground from "../../messages/en/theme-playground.json";
import trips from "../../messages/en/trips.json";

import type { AppLocale } from "./config";

/**
 * Every file in messages/en is one namespace. Register new files here (and in
 * next.config.ts when the i18n module is enabled); messages.test.ts checks it.
 */
export const messages = {
  auth,
  common,
  countries,
  offline,
  themePlayground,
  trips,
} as const;

const messagesByLocale: Record<AppLocale, typeof messages> = {
  en: messages,
};

export function getMessages(locale: AppLocale) {
  return messagesByLocale[locale];
}

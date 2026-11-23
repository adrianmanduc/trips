"use client";

import { useText } from "@/hooks/use-text";
import { isCountryCode } from "@/utils/countries";

/**
 * Country names from app copy. An unknown code (e.g. from a newer app
 * version) falls back to the code itself rather than failing.
 */
export function useCountryNames() {
  const t = useText("countries");

  return (code: string): string => (isCountryCode(code) ? t(code) : code);
}

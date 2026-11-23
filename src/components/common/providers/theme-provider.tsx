"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

import type { ReactNode } from "react";

export const THEME_STORAGE_KEY = "trips-theme";
export const THEMES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEMES)[number];

/**
 * Light and dark mode via the `dark` class on <html> (see tokens.css). The
 * choice is a per-browser preference stored in localStorage; "system" follows
 * the operating system. A blocking script applies it before paint.
 */
/*
 * The anti-flash script must run from the server HTML only. When React 19
 * re-renders it on the client it logs "Encountered a script tag"; marking the
 * client copy as non-executable silences that, and next-themes already sets
 * suppressHydrationWarning on the element, so the differing `type` is fine.
 */
const scriptProps = typeof window === "undefined" ? undefined : { type: "application/json" };

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      disableTransitionOnChange
      enableSystem
      attribute="class"
      defaultTheme="system"
      scriptProps={scriptProps}
      storageKey={THEME_STORAGE_KEY}
      themes={["light", "dark"]}
    >
      {children}
    </NextThemesProvider>
  );
}

export const routes = {
  home: "/",
  signIn: "/sign-in",
  devThemePlayground: "/dev/theme-playground",
} as const;

/** Path prefixes used for route-group checks (proxy access rules). */
export const routePrefixes = {
  api: "/api/",
  authApi: "/api/auth/",
  /** Password-protected share links (/share/<linkId>); access is checked by the share service. */
  share: "/share/",
  /** Development-only pages and routes; 404 everywhere else. */
  dev: "/dev/",
  devApi: "/api/dev/",
} as const;

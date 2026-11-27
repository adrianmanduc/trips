/**
 * The site's public origin, for full addresses such as the link preview image
 * (chat apps can't fetch a relative one). `NEXT_PUBLIC_SITE_URL` when set;
 * otherwise, on Vercel, the project's production domain, which Vercel
 * provides on every build (`NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL`, or
 * `VERCEL_PROJECT_PRODUCTION_URL` on the server), so a missing setting never
 * puts `localhost` into a live page; locally, the dev server.
 */
export function siteUrlFrom(env: Record<string, string | undefined>): string {
  const vercelDomain = env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = env.NEXT_PUBLIC_SITE_URL || (vercelDomain ? `https://${vercelDomain}` : "http://localhost:3090");

  return url.trim().replace(/\/+$/, "");
}

export const appConfig: AppConfig = {
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
  },
  httpClient: {
    requestTimeout: 15000,
  },
  queries: {
    staleTime: Infinity,
    retries: 1,
  },
  site: {
    // Named one by one: Next.js only builds in `process.env` values it can see by name.
    url: siteUrlFrom({
      NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
      NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
      VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    }),
  },
  // The trip map's provider; see src/features/trips/components/map/map-canvas.ts. Its key is not
  // here: this file is part of the public build (see src/features/trips/server/map-settings.ts).
  maps: {
    provider: "google",
  },
  // Where each page loads its data; see docs/agent-rules/project-architecture.md (Data loading).
  dataLoading: {
    tripList: "server",
    trip: "server",
  },
};

export type AppConfig = {
  supabase: {
    url: string,
    publishableKey: string
  },
  httpClient: {
    requestTimeout?: number
  },
  queries: {
    staleTime: number,
    retries: number
  },
  site: {
    url: string
  },
  maps: {
    /** Which adapter draws trip maps. Adding one: see `map-canvas.ts`. */
    provider: MapProvider
  },
  dataLoading: Record<DataLoadingPage, DataLoadingMode>
};

export type MapProvider = "google";

/**
 * `server`: the page fetches while rendering and hands the data to React
 * Query, so it arrives with the HTML (one request). `client`: the page
 * renders without data and the browser fetches it from `/api/...`.
 * Components read from React Query either way, so switching is this setting.
 */
export type DataLoadingMode = "server" | "client";

export type DataLoadingPage = "tripList" | "trip";

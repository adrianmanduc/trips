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
    url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3090").replace(/\/+$/, ""),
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
  dataLoading: Record<DataLoadingPage, DataLoadingMode>
};

/**
 * `server`: the page fetches while rendering and hands the data to React
 * Query, so it arrives with the HTML (one request). `client`: the page
 * renders without data and the browser fetches it from `/api/...`.
 * Components read from React Query either way, so switching is this setting.
 */
export type DataLoadingMode = "server" | "client";

export type DataLoadingPage = "tripList" | "trip";

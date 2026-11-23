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
  }
};

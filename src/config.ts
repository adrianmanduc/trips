export const appConfig: AppConfig = {
  environment: (process.env.NEXT_PUBLIC_APP_ENVIRONMENT || "local") as Environment,
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
  },
  httpClient: {
    requestTimeout: 15000,
  },
  queries: {
    client: {
      staleTime: Infinity,
      retries: 1,
    },
    server: {
      staleTime: Infinity,
      retries: 1,
      retryDelay: 250,
    },
  },
  site: {
    url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3090").replace(/\/+$/, ""),
  },
};

type Environment = "local" | "preview" | "production";

export type AppConfig = {
  environment: Environment,
  supabase: {
    url: string,
    publishableKey: string
  },
  httpClient: {
    requestTimeout?: number
  },
  queries: {
    client: {
      staleTime: number,
      retries: number,
      retryDelay?: number
    },
    server: {
      staleTime: number,
      retries: number,
      retryDelay?: number
    }
  },
  site: {
    url: string
  }
};

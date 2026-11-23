import { browserHttpClient } from "@/lib/http/browser-http-client";

import type { ServiceOptions } from "@/types";

export async function signInWithGoogle(payload: { redirectTo?: string }, options?: ServiceOptions) {
  const { redirectTo } = payload;
  const { httpClient = browserHttpClient, httpClientConfig } = options || {};
  const { data } = await httpClient.get<{ url: string }>(
    `/api/auth/oauth?${redirectTo ? `redirectTo=${encodeURIComponent(redirectTo)}` : ""}`,
    httpClientConfig
  );
  return data;
}

export function signOut(options?: ServiceOptions) {
  const { httpClient = browserHttpClient, httpClientConfig } = options || {};
  return httpClient.post("/api/auth/sign-out", {}, httpClientConfig);
}

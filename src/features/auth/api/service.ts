import { browserHttpClient } from "@/lib/http/browser-http-client";

/** The Google sign-in URL to send the browser to; `redirectTo` is where to land afterwards. */
export async function signInWithGoogle({ redirectTo }: { redirectTo?: string }) {
  const { data } = await browserHttpClient.get<{ url: string }>("/api/auth/oauth", {
    params: redirectTo ? { redirectTo } : undefined,
  });

  return data;
}

export function signOut() {
  return browserHttpClient.post("/api/auth/sign-out", {});
}

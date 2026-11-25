import { mutationOptions } from "@tanstack/react-query";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { clearOfflineData } from "@/lib/offline";
import { SessionStorage } from "@/lib/storage";
import { routes } from "@/utils/routes";

import { signInWithGoogle, signOut } from "./service";

import type { Route } from "next";

export const authMutations = {
  signInWithGoogle: () =>
    mutationOptions({
      mutationKey: ["auth", "sign-in", "google"],
      mutationFn: (payload: { redirectTo?: string | Route }) => signInWithGoogle(payload),
    }),
  signOut: () =>
    mutationOptions({
      mutationKey: ["auth", "sign-out"],
      mutationFn: () => signOut(),
    }),
};

export function useSignInWithGoogle() {
  return useMutation({
    ...authMutations.signInWithGoogle(),
    onSuccess: (data) => {
      if (data.url) {
        window.location.assign(data.url);
      }
    },
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();

  return useMutation({
    ...authMutations.signOut(),
    // Trip pages kept for offline reading hold the whole trip: they go on any
    // attempt to sign out, even one that fails (e.g. offline), not only a successful one.
    onMutate: () => clearOfflineData(),
    onSuccess: () => {
      queryClient.clear();
      // Unsaved edit drafts live in this tab's session storage and may hold private
      // details (booking references, personal details): they go with the session.
      SessionStorage.clear();
      // A full page load so server components re-render without the session.
      window.location.assign(routes.home);
    },
  });
}

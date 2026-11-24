import { useMutation, useQueryClient } from "@tanstack/react-query";

import { shareQueries } from "./queries";
import {
  createShareLink, deleteShareLink, setShareLinkPassword, updateShareLink
} from "./service";

import type { CreateShareLinkRequest, UpdateShareLinkRequest } from "../schema/requests";

/** Every share-link change refreshes the trip's list, whether it worked or not. */
function useInvalidateLinks(tripId: string) {
  const queryClient = useQueryClient();

  return () => queryClient.invalidateQueries({ queryKey: shareQueries.list(tripId).queryKey });
}

export function useCreateShareLink(tripId: string) {
  const onSettled = useInvalidateLinks(tripId);

  return useMutation({
    mutationFn: (input: CreateShareLinkRequest) => createShareLink(tripId, input),
    mutationKey: ["share-links", "create"],
    onSettled,
  });
}

export function useUpdateShareLink(tripId: string) {
  const onSettled = useInvalidateLinks(tripId);

  return useMutation({
    mutationFn: ({ input, linkId }: { linkId: string, input: UpdateShareLinkRequest }) => updateShareLink(tripId, linkId, input),
    mutationKey: ["share-links", "update"],
    onSettled,
  });
}

export function useSetShareLinkPassword(tripId: string) {
  const onSettled = useInvalidateLinks(tripId);

  return useMutation({
    mutationFn: ({ linkId, password }: { linkId: string, password: string }) => setShareLinkPassword(tripId, linkId, password),
    mutationKey: ["share-links", "password"],
    onSettled,
  });
}

export function useDeleteShareLink(tripId: string) {
  const onSettled = useInvalidateLinks(tripId);

  return useMutation({
    mutationFn: (linkId: string) => deleteShareLink(tripId, linkId),
    mutationKey: ["share-links", "delete"],
    onSettled,
  });
}

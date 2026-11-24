import "server-only";

import { authorize } from "@/features/access/authorize";
import { actorOf } from "@/features/access/viewer";

import type { ShareLinksRepository } from "./repository";
import type { CreateShareLinkRequest, UpdateShareLinkRequest } from "../schema/requests";
import type { ShareLink } from "../types";
import type { Viewer } from "@/features/access/viewer";

type ShareLinkServiceDeps = {
  repository: Pick<ShareLinksRepository, "create" | "delete" | "list" | "update">,
  hashPassword: (password: string) => Promise<string>,
  newId?: () => string
};

/**
 * Managing a trip's share links (`trip.share.manage`): list, create (live at
 * once, with its password), rename, change level, switch on or off, set a new
 * password, delete. Level, on/off and password changes end open sessions
 * (the database bumps the link's revision).
 */
export function createShareLinkService({
  hashPassword, newId = () => globalThis.crypto.randomUUID(), repository,
}: ShareLinkServiceDeps) {
  return {
    list(viewer: Viewer, tripId: string): Promise<ShareLink[]> {
      authorize(viewer, "trip.share.manage", tripId);

      return repository.list(tripId);
    },

    async create(viewer: Viewer, tripId: string, input: CreateShareLinkRequest): Promise<{ id: string }> {
      authorize(viewer, "trip.share.manage", tripId);
      const id = newId();

      await repository.create(tripId, {
        accessLevel: input.accessLevel, actor: actorOf(viewer), id, name: input.name, passwordHash: await hashPassword(input.password),
      });

      return { id };
    },

    async update(viewer: Viewer, tripId: string, linkId: string, input: UpdateShareLinkRequest): Promise<void> {
      authorize(viewer, "trip.share.manage", tripId);
      await repository.update(tripId, linkId, input);
    },

    async setPassword(viewer: Viewer, tripId: string, linkId: string, password: string): Promise<void> {
      authorize(viewer, "trip.share.manage", tripId);
      await repository.update(tripId, linkId, { passwordHash: await hashPassword(password) });
    },

    async remove(viewer: Viewer, tripId: string, linkId: string): Promise<void> {
      authorize(viewer, "trip.share.manage", tripId);
      await repository.delete(tripId, linkId);
    },
  };
}

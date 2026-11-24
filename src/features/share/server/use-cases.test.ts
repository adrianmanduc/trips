import {
  describe, expect, it, vi
} from "vitest";

import { AccessDeniedError } from "@/features/access/authorize";

import { createShareLinkService } from "./use-cases";

import type { Viewer } from "@/features/access/viewer";

vi.mock("server-only", () => ({}));

const tripId = "a0000000-0000-4000-8000-000000000000";
const member: Viewer = { kind: "member", role: "owner", userId: "u1", workspaceId: "w1" };
const linkViewer: Viewer = {
  accessLevel: "full", kind: "link", linkId: "l1", tripId, workspaceId: "w1"
};

function setup() {
  const repository = {
    create: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
    list: vi.fn(async () => []),
    update: vi.fn(async () => undefined),
  };
  const service = createShareLinkService({
    hashPassword: async (password) => `hashed:${password.length}`,
    newId: () => "new-link",
    repository,
  });

  return { repository, service };
}

describe("share link service", () => {
  it("creates a live link with only the password's hash, recording who made it", async () => {
    const { repository, service } = setup();

    await expect(service.create(member, tripId, { accessLevel: "highlights", name: "Parents", password: "kiwi-harbour-42" }))
      .resolves.toEqual({ id: "new-link" });
    expect(repository.create).toHaveBeenCalledWith(tripId, {
      accessLevel: "highlights", actor: "u1", id: "new-link", name: "Parents", passwordHash: "hashed:15",
    });
  });

  it("sets a new password as a hash", async () => {
    const { repository, service } = setup();

    await service.setPassword(member, tripId, "l1", "new-pass-word");
    expect(repository.update).toHaveBeenCalledWith(tripId, "l1", { passwordHash: "hashed:13" });
  });

  it("never lets a share-link viewer manage links", async () => {
    const { repository, service } = setup();

    expect(() => service.list(linkViewer, tripId)).toThrow(AccessDeniedError);
    await expect(service.remove(linkViewer, tripId, "l1")).rejects.toThrow(AccessDeniedError);
    expect(repository.list).not.toHaveBeenCalled();
    expect(repository.delete).not.toHaveBeenCalled();
  });
});

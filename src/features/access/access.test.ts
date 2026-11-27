import { describe, expect, it } from "vitest";

import {
  AccessDeniedError, authorize, authorizeMember, can, decideAccess
} from "./authorize";
import { PERMISSIONS } from "./permissions";
import { actorOf, permissionsOf } from "./viewer";

import type { Viewer } from "./viewer";

const tripId = "0c000000-0000-4000-8000-000000000001";
const otherTrip = "99999999-0000-4000-8000-000000000000";
const workspaceId = "0a000000-0000-4000-8000-000000000000";

const owner: Viewer = { kind: "member", role: "owner", userId: "11111111-1111-4111-8111-111111111111", workspaceId };
const admin: Viewer = { ...owner, role: "admin" };
const fullLink: Viewer = {
  accessLevel: "full", kind: "link", linkId: "link-full", tripId, workspaceId
};
const highlightsLink: Viewer = {
  accessLevel: "highlights", kind: "link", linkId: "link-hl", tripId, workspaceId
};

describe("permissions", () => {
  it("gives each viewer exactly its permission set", () => {
    expect([...permissionsOf(owner)]).toEqual([...PERMISSIONS]);
    expect([...permissionsOf(admin)]).toEqual([...PERMISSIONS]);
    expect([...permissionsOf(fullLink)]).toEqual(["trip.view", "trip.viewPrivate"]);
    expect([...permissionsOf(highlightsLink)]).toEqual(["trip.view"]);
  });

  it("never lets a link viewer change anything", () => {
    for (const viewer of [fullLink, highlightsLink]) {
      for (const permission of [
        "todo.setStatus", "trip.edit", "trip.create", "trip.share.manage", "trip.export.full", "trip.delete", "places.lookup",
      ] as const) {
        expect(can(viewer, permission, tripId)).toBe(false);
      }
    }
  });

  it("binds a link viewer to its own trip and hides any other", () => {
    expect(decideAccess(fullLink, "trip.view", tripId)).toBe("allowed");
    expect(decideAccess(fullLink, "trip.view", otherTrip)).toBe("not_found");
    expect(() => authorize(highlightsLink, "trip.view", otherTrip)).toThrow(AccessDeniedError);
  });

  it("leaves workspace isolation of members to the trip loader", () => {
    // Any trip id passes here; the workspace-scoped repository decides whether it exists.
    expect(can(owner, "trip.delete", otherTrip)).toBe(true);
  });
});

describe("authorizeMember", () => {
  it("accepts a member with the permission", () => {
    expect(() => authorizeMember(admin, "trip.create")).not.toThrow();
  });

  it("refuses share-link viewers workspace-level actions", () => {
    expect(() => authorizeMember(fullLink, "trip.view")).toThrow(AccessDeniedError);
  });
});

describe("actorOf", () => {
  it("attributes writes to members only", () => {
    expect(actorOf(owner)).toBe(owner.kind === "member" ? owner.userId : null);
    expect(actorOf(fullLink)).toBeNull();
  });
});

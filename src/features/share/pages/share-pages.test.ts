import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { ShareGatePage } from "./share-gate";
import { ShareTripLayout, redirectViewerToToday, requireFullTrip } from "./share-trip-layout";

import type { LinkViewer } from "../server/link-access";
import type { ShareLinkState } from "../server/link-session";
import type { ReactElement } from "react";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  usePathname: () => "/",
}));
vi.mock("@/i18n/get-text", () => ({ getText: async () => (key: string) => key }));

const mocks = vi.hoisted(() => ({
  getToday: vi.fn(),
  getTrip: vi.fn(),
  lookupLink: vi.fn(),
  resolveLinkViewer: vi.fn(),
}));

vi.mock("../server/link-access", async (importOriginal) => ({
  ...await importOriginal<object>(),
  lookupLink: mocks.lookupLink,
  resolveLinkViewer: mocks.resolveLinkViewer,
}));
vi.mock("@/features/trips/server/context", () => ({
  createTripServiceFor: () => ({ getToday: mocks.getToday, getTrip: mocks.getTrip }),
}));

const linkId = "6c9a69d1-a634-470a-8f38-9ee06e670bbd";
const tripId = "a0000000-0000-4000-8000-000000000000";
const viewer = (accessLevel: "full" | "highlights" = "highlights"): LinkViewer => ({
  accessLevel, kind: "link", linkId, tripId, workspaceId: "ws-1",
});
const openLink: ShareLinkState = {
  accessLevel: "highlights", enabled: true, expiresAt: null, linkId, passwordHash: "$argon2id$x", revision: 1, tripId, workspaceId: "ws-1",
};

const gate = (id: string, error?: string) =>
  ShareGatePage({ params: Promise.resolve({ linkId: id }), searchParams: Promise.resolve(error ? { error } : {}) }) as Promise<ReactElement<Record<string, unknown>>>;

afterEach(() => vi.clearAllMocks());

describe("the share gate page", () => {
  it("asks for the password of an open link, passing on why the last try failed", async () => {
    mocks.resolveLinkViewer.mockResolvedValueOnce(null);
    mocks.lookupLink.mockResolvedValueOnce(openLink);

    expect((await gate(linkId, "throttled")).props).toEqual({ error: "throttled", linkId });
  });

  it("shows the same unavailable page for a malformed, unknown or switched-off link", async () => {
    mocks.resolveLinkViewer.mockResolvedValue(null);
    mocks.lookupLink.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...openLink, enabled: false });

    const pages = [await gate("not-a-link"), await gate(linkId), await gate(linkId)];

    expect(pages.map((page) => [page.type, page.props])).toEqual(Array(3).fill([pages[0].type, {}]));
  });

  it("sends another spelling of the id to the canonical address, keeping the error", async () => {
    await expect(gate(linkId.toUpperCase(), "password")).rejects.toThrow(`REDIRECT /share/${linkId}?error=password`);
    expect(mocks.lookupLink).not.toHaveBeenCalled();
  });

  it("opens the trip straight away for a viewer with a valid session, on today's day during the trip", async () => {
    mocks.resolveLinkViewer.mockResolvedValueOnce(viewer());
    mocks.getToday.mockResolvedValueOnce({ section: null });

    await expect(gate(linkId)).rejects.toThrow(`REDIRECT /share/${linkId}/travel`);

    mocks.resolveLinkViewer.mockResolvedValueOnce(viewer());
    mocks.getToday.mockResolvedValueOnce({ section: { id: "day-3" } });

    await expect(gate(linkId)).rejects.toThrow(`REDIRECT /share/${linkId}/travel/days/day-3`);
  });
});

describe("the shared trip's pages", () => {
  const layout = (id = linkId) => ShareTripLayout({ children: null, layout: "travel", linkId: id }) as Promise<ReactElement<{ value: Record<string, unknown> }>>;

  it("loads the trip on the server through the viewer and hands it to the shell under the share link", async () => {
    const model = { audience: "viewer", content: "shareable" };
    mocks.resolveLinkViewer.mockResolvedValueOnce(viewer());
    mocks.getTrip.mockResolvedValueOnce(model);

    const frame = (await layout()).props.value;

    expect(mocks.getTrip).toHaveBeenCalledWith(viewer(), tripId);
    expect(frame).toMatchObject({ base: `/share/${linkId}`, model });
  });

  it("sends a browser without a valid session, or with another spelling of the id, to the gate", async () => {
    mocks.resolveLinkViewer.mockResolvedValueOnce(null);

    await expect(layout()).rejects.toThrow(`REDIRECT /share/${linkId}`);
    await expect(layout(linkId.toUpperCase())).rejects.toThrow(`REDIRECT /share/${linkId}`);
    expect(mocks.getTrip).not.toHaveBeenCalled();
  });

  it("opens Travel on today's day for a viewer", async () => {
    mocks.resolveLinkViewer.mockResolvedValueOnce(viewer());
    mocks.getToday.mockResolvedValueOnce({ section: { id: "day-6" } });

    await expect(redirectViewerToToday(linkId)).rejects.toThrow(`REDIRECT /share/${linkId}/travel/days/day-6`);
  });

  it("has Resources for Full trip viewers only", async () => {
    mocks.resolveLinkViewer.mockResolvedValueOnce(viewer("highlights")).mockResolvedValueOnce(viewer("full"));

    await expect(requireFullTrip(linkId)).rejects.toThrow("NOT_FOUND");
    await expect(requireFullTrip(linkId)).resolves.toBeUndefined();
  });
});

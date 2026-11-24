import { browserHttpClient } from "@/lib/http/browser-http-client";

import type { CreateShareLinkRequest, UpdateShareLinkRequest } from "../schema/requests";
import type { ShareLink } from "../types";

type Envelope<T> = { data: T };

const linksPath = (tripId: string) => `/api/trips/${encodeURIComponent(tripId)}/share-links`;
const linkPath = (tripId: string, linkId: string) => `${linksPath(tripId)}/${encodeURIComponent(linkId)}`;

export async function listShareLinks(tripId: string): Promise<ShareLink[]> {
  const { data } = await browserHttpClient.get<Envelope<ShareLink[]>>(linksPath(tripId));
  return data.data;
}

export async function createShareLink(tripId: string, input: CreateShareLinkRequest): Promise<{ id: string }> {
  const { data } = await browserHttpClient.post<Envelope<{ id: string }>>(linksPath(tripId), input);
  return data.data;
}

export async function updateShareLink(tripId: string, linkId: string, input: UpdateShareLinkRequest): Promise<void> {
  await browserHttpClient.patch(linkPath(tripId, linkId), input);
}

export async function setShareLinkPassword(tripId: string, linkId: string, password: string): Promise<void> {
  await browserHttpClient.post(`${linkPath(tripId, linkId)}/password`, { password });
}

export async function deleteShareLink(tripId: string, linkId: string): Promise<void> {
  await browserHttpClient.delete(linkPath(tripId, linkId));
}

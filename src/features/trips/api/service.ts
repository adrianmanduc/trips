import { browserHttpClient } from "@/lib/http/browser-http-client";

import type {
  CreateTripRequest,
  DateRangeConfirmRequest,
  DateRangePreviewRequest,
  DuplicateTripRequest,
  ImportConfirmRequest,
  ImportIntoTripRequest,
  RestoreSnapshotRequest,
  SaveSnapshotRequest,
} from "../schema/requests";
import type { TripChangeSet } from "../schema/trip-changes";
import type { TodoStatus } from "../schema/trip-document";
import type {
  DateRangePreview,
  ImportPreview,
  RestorePreview,
  TodoStatusResult,
  TripListItem,
  TripReadModel,
  TripSnapshotListItem,
} from "../types";

type Envelope<T> = { data: T };

const tripPath = (tripId: string) => `/api/trips/${encodeURIComponent(tripId)}`;

export async function listTrips(): Promise<TripListItem[]> {
  const { data } = await browserHttpClient.get<Envelope<TripListItem[]>>("/api/trips");
  return data.data;
}

export async function getTrip(tripId: string): Promise<TripReadModel> {
  const { data } = await browserHttpClient.get<Envelope<TripReadModel>>(tripPath(tripId));
  return data.data;
}

export async function createTrip(input: CreateTripRequest): Promise<{ tripId: string }> {
  const { data } = await browserHttpClient.post<Envelope<{ tripId: string }>>("/api/trips", input);
  return data.data;
}

export async function previewImport(document: string): Promise<ImportPreview> {
  const { data } = await browserHttpClient.post<Envelope<ImportPreview>>("/api/trips/import/preview", { document });
  return data.data;
}

export async function confirmImport(input: ImportConfirmRequest): Promise<{ tripId: string }> {
  const { data } = await browserHttpClient.post<Envelope<{ tripId: string }>>("/api/trips/import/confirm", input);
  return data.data;
}

/** Replaces everything in the trip with the file's content; 409 if the trip changed since `expectedRevision`. */
export async function importIntoTrip(tripId: string, input: ImportIntoTripRequest): Promise<{ revision: number }> {
  const { data } = await browserHttpClient.post<Envelope<{ revision: number }>>(`${tripPath(tripId)}/import`, input);
  return data.data;
}

export async function duplicateTrip(tripId: string, input: DuplicateTripRequest): Promise<{ tripId: string }> {
  const { data } = await browserHttpClient.post<Envelope<{ tripId: string }>>(`${tripPath(tripId)}/duplicate`, input);
  return data.data;
}

export async function applyTripChanges(tripId: string, changeSet: TripChangeSet): Promise<{ revision: number }> {
  const { data } = await browserHttpClient.post<Envelope<{ revision: number }>>(`${tripPath(tripId)}/changes`, changeSet);
  return data.data;
}

export async function setTodoStatus(tripId: string, todoId: string, status: TodoStatus): Promise<TodoStatusResult> {
  const { data } = await browserHttpClient.put<Envelope<TodoStatusResult>>(
    `${tripPath(tripId)}/todos/${encodeURIComponent(todoId)}/status`,
    { status },
  );
  return data.data;
}

export async function previewDateRange(tripId: string, input: DateRangePreviewRequest): Promise<DateRangePreview> {
  const { data } = await browserHttpClient.post<Envelope<DateRangePreview>>(`${tripPath(tripId)}/date-range/preview`, input);
  return data.data;
}

export async function confirmDateRange(tripId: string, input: DateRangeConfirmRequest): Promise<{ revision: number }> {
  const { data } = await browserHttpClient.post<Envelope<{ revision: number }>>(`${tripPath(tripId)}/date-range/confirm`, input);
  return data.data;
}

export async function deleteTrip(tripId: string, expectedRevision: number): Promise<void> {
  await browserHttpClient.delete(tripPath(tripId), { data: { expectedRevision } });
}

const snapshotsPath = (tripId: string) => `${tripPath(tripId)}/snapshots`;
const snapshotPath = (tripId: string, snapshotId: string) => `${snapshotsPath(tripId)}/${encodeURIComponent(snapshotId)}`;

export async function listSnapshots(tripId: string): Promise<TripSnapshotListItem[]> {
  const { data } = await browserHttpClient.get<Envelope<TripSnapshotListItem[]>>(snapshotsPath(tripId));
  return data.data;
}

export async function saveSnapshot(tripId: string, input: SaveSnapshotRequest): Promise<{ id: string }> {
  const { data } = await browserHttpClient.post<Envelope<{ id: string }>>(snapshotsPath(tripId), input);
  return data.data;
}

export async function deleteSnapshot(tripId: string, snapshotId: string): Promise<void> {
  await browserHttpClient.delete(snapshotPath(tripId, snapshotId));
}

export async function previewRestore(tripId: string, snapshotId: string): Promise<RestorePreview> {
  const { data } = await browserHttpClient.get<Envelope<RestorePreview>>(`${snapshotPath(tripId, snapshotId)}/preview`);
  return data.data;
}

/** Replaces everything in the trip with the saved version; 409 if the trip changed since `expectedRevision`. */
export async function restoreSnapshot(tripId: string, snapshotId: string, input: RestoreSnapshotRequest): Promise<{ revision: number }> {
  const { data } = await browserHttpClient.post<Envelope<{ revision: number }>>(`${snapshotPath(tripId, snapshotId)}/restore`, input);
  return data.data;
}

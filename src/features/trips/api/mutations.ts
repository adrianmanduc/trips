import { mutationOptions, useMutation, useQueryClient } from "@tanstack/react-query";

import { tripQueries } from "./queries";
import {
  applyTripChanges,
  confirmDateRange,
  confirmImport,
  createTrip,
  deleteSnapshot,
  deleteTrip,
  duplicateTrip,
  findPlaces,
  importIntoTrip,
  locatePlace,
  previewDateRange,
  previewImport,
  refreshPlaces,
  restoreSnapshot,
  saveSnapshot,
  setTodoStatus,
  suggestPlaces,
} from "./service";

import type {
  CreateTripRequest,
  DateRangeConfirmRequest,
  DateRangePreviewRequest,
  DuplicateTripRequest,
  ImportConfirmRequest,
  ImportIntoTripRequest,
  PlaceFindTarget,
  PlaceLocateRequest,
  PlaceSuggestRequest,
  SaveSnapshotRequest,
} from "../schema/requests";
import type { TripChangeSet } from "../schema/trip-changes";
import type { TodoStatus } from "../schema/trip-document";
import type { TripReadModel } from "../types";

export const tripMutations = {
  applyChanges: () =>
    mutationOptions({
      mutationFn: ({ changeSet, tripId }: { tripId: string, changeSet: TripChangeSet }) => applyTripChanges(tripId, changeSet),
      mutationKey: ["trips", "changes"],
    }),
  confirmDateRange: () =>
    mutationOptions({
      mutationFn: ({ input, tripId }: { tripId: string, input: DateRangeConfirmRequest }) => confirmDateRange(tripId, input),
      mutationKey: ["trips", "date-range", "confirm"],
    }),
  confirmImport: () =>
    mutationOptions({
      mutationFn: (input: ImportConfirmRequest) => confirmImport(input),
      mutationKey: ["trips", "import", "confirm"],
    }),
  create: () =>
    mutationOptions({
      mutationFn: (input: CreateTripRequest) => createTrip(input),
      mutationKey: ["trips", "create"],
    }),
  delete: () =>
    mutationOptions({
      mutationFn: ({ expectedRevision, tripId }: { tripId: string, expectedRevision: number }) => deleteTrip(tripId, expectedRevision),
      mutationKey: ["trips", "delete"],
    }),
  duplicate: () =>
    mutationOptions({
      mutationFn: ({ input, tripId }: { tripId: string, input: DuplicateTripRequest }) => duplicateTrip(tripId, input),
      mutationKey: ["trips", "duplicate"],
    }),
  previewDateRange: () =>
    mutationOptions({
      mutationFn: ({ input, tripId }: { tripId: string, input: DateRangePreviewRequest }) => previewDateRange(tripId, input),
      mutationKey: ["trips", "date-range", "preview"],
    }),
  importIntoTrip: () =>
    mutationOptions({
      mutationFn: ({ input, tripId }: { tripId: string, input: ImportIntoTripRequest }) => importIntoTrip(tripId, input),
      mutationKey: ["trips", "import", "into-trip"],
    }),
  previewImport: () =>
    mutationOptions({
      mutationFn: (document: string) => previewImport(document),
      mutationKey: ["trips", "import", "preview"],
    }),
  setTodoStatus: () =>
    mutationOptions({
      mutationFn: ({ status, todoId, tripId }: { tripId: string, todoId: string, status: TodoStatus }) =>
        setTodoStatus(tripId, todoId, status),
      mutationKey: ["trips", "todo-status"],
    }),
};

/** Refreshes the list and, when given, one trip after a write. */
function useInvalidateTrips() {
  const queryClient = useQueryClient();

  return (tripId?: string) => Promise.all([
    queryClient.invalidateQueries({ queryKey: tripQueries.list().queryKey }),
    tripId ? queryClient.invalidateQueries({ queryKey: tripQueries.detail(tripId).queryKey }) : undefined,
  ]);
}

export function useCreateTrip() {
  const invalidate = useInvalidateTrips();

  return useMutation({ ...tripMutations.create(), onSuccess: () => invalidate() });
}

export function usePreviewImport() {
  return useMutation(tripMutations.previewImport());
}

export function useConfirmImport() {
  const invalidate = useInvalidateTrips();

  return useMutation({ ...tripMutations.confirmImport(), onSuccess: () => invalidate() });
}

/** Replaces a trip's content from a file; the trip and the list refetch either way (a conflict shows the latest). */
export function useImportIntoTrip() {
  const invalidate = useInvalidateTrips();

  return useMutation({ ...tripMutations.importIntoTrip(), onSettled: (_data, _error, { tripId }) => invalidate(tripId) });
}

export function useDuplicateTrip() {
  const invalidate = useInvalidateTrips();

  return useMutation({ ...tripMutations.duplicate(), onSuccess: () => invalidate() });
}

export function useApplyTripChanges() {
  const invalidate = useInvalidateTrips();

  return useMutation({ ...tripMutations.applyChanges(), onSettled: (_data, _error, { tripId }) => invalidate(tripId) });
}

export function usePreviewDateRange() {
  return useMutation(tripMutations.previewDateRange());
}

export function useConfirmDateRange() {
  const invalidate = useInvalidateTrips();

  return useMutation({ ...tripMutations.confirmDateRange(), onSettled: (_data, _error, { tripId }) => invalidate(tripId) });
}

/** Saves the trip as it is now; the list refreshes either way. */
export function useSaveSnapshot(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SaveSnapshotRequest) => saveSnapshot(tripId, input),
    mutationKey: ["trips", "snapshots", "save"],
    onSettled: () => queryClient.invalidateQueries({ queryKey: tripQueries.snapshots(tripId).queryKey }),
  });
}

export function useDeleteSnapshot(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (snapshotId: string) => deleteSnapshot(tripId, snapshotId),
    mutationKey: ["trips", "snapshots", "delete"],
    onSettled: () => queryClient.invalidateQueries({ queryKey: tripQueries.snapshots(tripId).queryKey }),
  });
}

/** Replaces the trip with a saved version; the trip (and its snapshot list) refetch either way. */
export function useRestoreSnapshot(tripId: string) {
  const invalidate = useInvalidateTrips();

  return useMutation({
    mutationFn: ({ expectedRevision, snapshotId }: { snapshotId: string, expectedRevision: number }) =>
      restoreSnapshot(tripId, snapshotId, { expectedRevision }),
    mutationKey: ["trips", "snapshots", "restore"],
    onSettled: () => invalidate(tripId),
  });
}

export function useDeleteTrip() {
  const queryClient = useQueryClient();

  return useMutation({
    ...tripMutations.delete(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: tripQueries.list().queryKey }),
    onSuccess: (_data, { tripId }) => {
      queryClient.removeQueries({ queryKey: tripQueries.detail(tripId).queryKey });
    },
  });
}

type TodoState = { status: TodoStatus, completedAt: string | null, version?: number };

/**
 * Marks a task in the cached trip, wherever it is shown (day view, Trip
 * To-dos, either layout). With a version (from the server), a member's
 * cached record version is updated too, so the next edit of that task is
 * not refused as stale.
 */
export function withTodoStatus(model: TripReadModel, todoId: string, { completedAt, status, version }: TodoState): TripReadModel {
  // The shareable view is read-only and carries no completion details.
  if (model.audience === "viewer" && model.content === "shareable") {
    return model;
  }

  const trip = {
    ...model.trip,
    todos: model.trip.todos.map((todo) => (
      todo.id === todoId ? { ...todo, completedAt: completedAt ?? undefined, status } : todo
    )),
  };

  if (model.audience === "member") {
    return { ...model, trip, versions: version === undefined ? model.versions : { ...model.versions, [todoId]: version } };
  }

  return { ...model, trip };
}

type TodoStatusContext = { previous: TodoState | undefined };

/**
 * Ticks or unticks a task. The checkbox changes at once on every surface.
 * On failure only that task goes back to its previous state (other ticks in
 * flight keep theirs) and the caller shows a retry toast; on success the
 * server's completion time and version replace the optimistic ones.
 */
export function useSetTodoStatus() {
  const queryClient = useQueryClient();

  const update = (tripId: string, todoId: string, state: TodoState) => {
    queryClient.setQueryData(tripQueries.detail(tripId).queryKey, (model) => (
      model ? withTodoStatus(model, todoId, state) : model
    ));
  };

  return useMutation({
    ...tripMutations.setTodoStatus(),
    onMutate: async ({ status, todoId, tripId }): Promise<TodoStatusContext> => {
      const { queryKey } = tripQueries.detail(tripId);
      await queryClient.cancelQueries({ queryKey });
      const todo = queryClient.getQueryData(queryKey)?.trip.todos.find((candidate) => candidate.id === todoId);
      // Only the complete trip carries completion times; the shareable one never changes here.
      const previous = todo
        ? { completedAt: (todo as { completedAt?: string }).completedAt ?? null, status: todo.status }
        : undefined;

      update(tripId, todoId, { completedAt: status === "done" ? new Date().toISOString() : null, status });

      return { previous };
    },
    // A failed tick reloads the trip, so it shows what the server holds. A tick that worked needs no reload:
    // the answer carries the task's state and version, and a tick leaves the trip's revision alone.
    onError: (_error, { todoId, tripId }, context) => {
      const previous = (context as TodoStatusContext | undefined)?.previous;

      if (previous) {
        update(tripId, todoId, previous);
      }

      void queryClient.invalidateQueries({ queryKey: tripQueries.detail(tripId).queryKey });
    },
    onSuccess: (result, { tripId }) => {
      update(tripId, result.id, result);
    },
  });
}

/* Place lookups read from Google and save nothing, so no query is refreshed. They are not retried: each call is billed. */

export function useSuggestPlaces(tripId: string) {
  return useMutation({
    mutationFn: (input: PlaceSuggestRequest) => suggestPlaces(tripId, input),
    mutationKey: ["trips", "places", "suggest"],
    retry: false,
  });
}

export function useLocatePlace(tripId: string) {
  return useMutation({
    mutationFn: (input: PlaceLocateRequest) => locatePlace(tripId, input),
    mutationKey: ["trips", "places", "locate"],
    retry: false,
  });
}

export function useFindPlaces(tripId: string) {
  return useMutation({
    mutationFn: (targets: PlaceFindTarget[]) => findPlaces(tripId, targets),
    mutationKey: ["trips", "places", "find"],
    retry: false,
  });
}

/** Refreshes old Google coordinates; the trip is read again only when some changed. */
export function useRefreshPlaces(tripId: string) {
  const invalidate = useInvalidateTrips();

  return useMutation({
    mutationFn: () => refreshPlaces(tripId),
    mutationKey: ["trips", "places", "refresh"],
    // Not awaited: the next batch need not wait for the trip to be read again.
    onSuccess: (result) => {
      if (result.refreshed + result.removed > 0) {
        void invalidate(tripId);
      }
    },
    retry: false,
  });
}

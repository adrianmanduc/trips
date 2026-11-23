import { mutationOptions } from "@tanstack/react-query";

import { useMutation, useQueryClient } from "@/lib/react-query";

import { tripQueries } from "./queries";
import {
  applyTripChanges,
  confirmDateRange,
  confirmImport,
  createTrip,
  deleteTrip,
  duplicateTrip,
  previewDateRange,
  previewImport,
  setTodoStatus,
} from "./service";

import type {
  CreateTripRequest,
  DateRangeConfirmRequest,
  DateRangePreviewRequest,
  DuplicateTripRequest,
  ImportConfirmRequest,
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

export function useDeleteTrip() {
  const queryClient = useQueryClient();

  return useMutation({
    ...tripMutations.delete(),
    onSuccess: async (_data, { tripId }) => {
      queryClient.removeQueries({ queryKey: tripQueries.detail(tripId).queryKey });
      await queryClient.invalidateQueries({ queryKey: tripQueries.list().queryKey });
    },
  });
}

/** Marks a task in the cached trip, wherever it is shown (day view, Trip To-dos, either layout). */
export function withTodoStatus(model: TripReadModel, todoId: string, status: TodoStatus, completedAt: string | null): TripReadModel {
  // Only members tick tasks; the shareable view never changes from here.
  if (model.audience === "viewer" && model.content === "shareable") {
    return model;
  }

  return {
    ...model,
    trip: {
      ...model.trip,
      todos: model.trip.todos.map((todo) => (
        todo.id === todoId ? { ...todo, completedAt: completedAt ?? undefined, status } : todo
      )),
    },
  };
}

/**
 * Ticks or unticks a task. The checkbox changes at once on every surface;
 * on failure it rolls back (the caller shows a retry toast).
 */
type TodoStatusContext = { previous: TripReadModel | undefined };

export function useSetTodoStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    ...tripMutations.setTodoStatus(),
    onMutate: async ({ status, todoId, tripId }): Promise<TodoStatusContext> => {
      const { queryKey } = tripQueries.detail(tripId);
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData(queryKey);

      if (previous) {
        const completedAt = status === "done" ? new Date().toISOString() : null;
        queryClient.setQueryData(queryKey, withTodoStatus(previous, todoId, status, completedAt));
      }

      return { previous };
    },
    onError: (_error, { tripId }, context) => {
      const previous = (context as TodoStatusContext | undefined)?.previous;

      if (previous) {
        queryClient.setQueryData(tripQueries.detail(tripId).queryKey, previous);
      }
    },
    onSettled: (_data, _error, { tripId }) =>
      queryClient.invalidateQueries({ queryKey: tripQueries.detail(tripId).queryKey }),
  });
}
